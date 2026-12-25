import { Router, Request, Response } from "express";
import express from "express";
import { timingSafeEqual } from "crypto";
import { rateLimit } from "../middleware/security";
import prisma from "../prisma/client";
import { PolicyConfigService } from "../services/policyConfig.service";
import { fromTerminalItself } from "../services/biometricAttendance.service";
import {
    parseAttlogBody,
    ingestPunches,
    parseUserinfoBody,
    ingestDeviceUsers,
} from "../services/biometricAttendance.service";
import { pendingFor, reportResult, pushLinesFor, reportPushResults, DeviceCommandError } from "../services/deviceCommands.service";
import { shouldRequestRoster } from "../services/biometricRosterGuard";

/**
 * eSSL / ZKTeco ADMS ("push SDK") receiver.
 *
 * Mounted at the domain ROOT (not /api) because the device firmware uses
 * fixed paths: /iclock/cdata, /iclock/getrequest, /iclock/devicecmd. Some
 * firmware (older eSSL / ZKTeco builds) suffixes every path with ".aspx"
 * (/iclock/cdata.aspx etc.), so every route matches both forms. The device
 * authenticates only by its serial number (SN query param); we check that
 * against hr_biometric_devices and, optionally, a shared key
 * (ESSL_ADMS_KEY -> ?pushcommkey=).
 *
 * All responses are text/plain. The device retries a push until it gets a
 * 200 whose body starts with "OK", so ingestion is idempotent (the
 * (serial,user,punchAt) unique key) and a processing error still returns OK
 * once the row is safely stored.
 */
const router = Router();

// Match both the bare path and the ".aspx"-suffixed form some firmware uses.
const p = (path: string) => [path, `${path}.aspx`];

// The device sends text/plain (often with no charset); parse any body as
// text. The limit is generous - a first-connect backlog dump can be large.
// Only the device paths, and no more often than a real terminal calls them.
router.use("/iclock", rateLimit({ windowMs: 60_000, max: 600 }));
router.use("/iclock", express.text({ type: () => true, limit: "5mb" }));

const ADMS_KEY = process.env.ESSL_ADMS_KEY || "";
const ADMS_KEYS = [ADMS_KEY, process.env.ESSL_ADMS_KEY_ALT || ""].filter(Boolean);
const AUTOREGISTER = /^(1|true|yes)$/i.test(process.env.ESSL_ADMS_AUTOREGISTER || "");

function ok(res: Response, body = "OK") {
    res.set("Content-Type", "text/plain").status(200).send(body);
}

function getSerial(req: Request): string {
    const sn = req.query.SN ?? req.query.sn;
    return (Array.isArray(sn) ? sn[0] : sn ?? "").toString().trim();
}

// Terminals that cannot send a key (most cannot) are known by their registered serial number alone. Off unless this is "true".
// Only the terminal's own paths are opened this way; the office agent's paths (agentDevice) always need the key.
const SERIAL_ONLY = process.env.ESSL_SERIAL_ONLY === "true";

function keyOk(req: Request, strict = false): boolean {
    if (SERIAL_ONLY && !strict) return true;
    // Without a key a device is known only by its serial number, which is not a secret. Allowed on the office network
    // while developing; in production the key is required, so nobody can post made-up punches.
    // Many terminals cannot send a key. ESSL_LAN_ONLY=true states that the web server only accepts the device paths
    // from the office network (deploy/Caddyfile does); without that statement, production requires the key.
    if (!ADMS_KEY) return process.env.NODE_ENV !== "production" || process.env.ESSL_LAN_ONLY === "true";
    const k = Buffer.from((req.query.pushcommkey ?? req.query.key ?? req.get("X-ADMS-Key") ?? "").toString());
    return ADMS_KEYS.some((w) => { const want = Buffer.from(w); return k.length === want.length && timingSafeEqual(k, want); });
}

/** What is wrong with a terminal, in words, shown to HR on the device screen. Written at most every 5 minutes per device. */
const issueAt = new Map<string, number>();
async function noteIssue(serial: string, text: string) {
    if (!serial || Date.now() - (issueAt.get(serial) ?? 0) < 5 * 60_000) return;
    issueAt.set(serial, Date.now());
    await prisma.biometricDevice.updateMany({ where: { serialNumber: serial }, data: { lastPollError: text, lastPolledAt: new Date() } }).catch(() => undefined);
}
async function clearIssue(serial: string) {
    issueAt.delete(serial);
    await prisma.biometricDevice.updateMany({ where: { serialNumber: serial, lastPollError: { not: null } }, data: { lastPollError: null } }).catch(() => undefined);
}
const KEY_PROBLEM = "The terminal is calling the server, but the key it sends is not accepted, so its punches are ignored. Set the same key on the terminal and the server.";

/**
 * Resolve the device row for this request.
 *   - unknown serial (and AUTOREGISTER off) -> null: nothing is stored.
 *   - known but inactive -> { device, fold: false }: raw punches ARE
 *     stored (so nothing is lost during the enable window) but not folded
 *     into attendance until HR activates the device.
 *   - known and active -> { device, fold: true }.
 * lastSeenAt is bumped whenever the serial is known.
 */
async function resolveDevice(serial: string): Promise<{ device: { id: string; serialNumber: string }; fold: boolean } | null> {
    if (!serial) return null;
    let device = await prisma.biometricDevice.findUnique({ where: { serialNumber: serial } });
    if (!device && AUTOREGISTER) {
        device = await prisma.biometricDevice.create({
            data: { serialNumber: serial, name: `Auto-registered ${serial}`, isActive: false },
        });
        console.warn(`[iclock] auto-registered new device ${serial} (inactive - activate it in HR to start folding attendance)`);
    }
    if (!device) {
        console.warn(`[iclock] push from unregistered device SN=${serial}; ignored`);
        return null;
    }
    await prisma.biometricDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
    if (!device.isActive) {
        console.warn(`[iclock] push from inactive device SN=${serial}; punches stored, not folded`);
    }
    return { device, fold: device.isActive };
}

/** Persist how far the device clock is from ours (device ahead = positive). */
async function recordClockSkew(deviceId: string, punches: { punchAt: Date }[]) {
    if (punches.length === 0) return;
    const newest = Math.max(...punches.map((p) => p.punchAt.getTime()));
    const skewSeconds = Math.round((newest - Date.now()) / 1000);
    await prisma.biometricDevice.update({
        where: { id: deviceId },
        data: { clockSkewSeconds: skewSeconds, clockCheckedAt: new Date() },
    });
    if (Math.abs(skewSeconds) > 300) {
        console.warn(`[iclock] device ${deviceId} clock skew ${skewSeconds}s - late/short-hours calc will be off until corrected`);
    }
}

/**
 * GET /iclock/cdata - device handshake. The response is the device config
 * registry; the important lines are Stamp resets and the transfer flags
 * that switch real-time attendance push on.
 */
router.get(p("/iclock/cdata"), async (req: Request, res: Response) => {
    const serial = getSerial(req);
    if (!keyOk(req)) { await noteIssue(serial, KEY_PROBLEM); return ok(res); } // never 401 - just don't configure it
    await resolveDevice(serial);
    const cfg = [
        `GET OPTION FROM: ${serial}`,
        "ATTLOGStamp=0",
        "OPERLOGStamp=0",
        "ATTPHOTOStamp=0",
        "ErrorDelay=30",
        "Delay=10",
        "TransTimes=00:00;23:59",
        "TransInterval=1",
        // bit0 = ATTLOG on, rest off (no operlog/photo push)
        "TransFlag=1000000000",
        "Realtime=1",
        "Encrypt=0",
    ].join("\n");
    return ok(res, cfg);
});

/**
 * POST /iclock/cdata?table=ATTLOG - the actual punch batch.
 *   table=USERINFO (or USER lines inside an OPERLOG batch) -> the device's
 *   user roster, captured for HR to map to employees.
 *   table=ATTPHOTO / other -> acknowledged and ignored.
 */
router.post(p("/iclock/cdata"), async (req: Request, res: Response) => {
    const serial = getSerial(req);
    const table = (req.query.table ?? "").toString().toUpperCase();
    if (!keyOk(req)) { await noteIssue(serial, KEY_PROBLEM); return ok(res); }

    // The office program says how it is getting on with the terminal, so a silent terminal can be told apart:
    // the office PC is off, the PC cannot reach the terminal, or the terminal is simply quiet.
    if (table === "AGENTSTATUS") {
        if (!keyOk(req, true)) return res.status(403).json({ success: false });
        const msg = typeof req.body === "string" ? req.body.trim().slice(0, 300) : "";
        await prisma.biometricDevice.updateMany({ where: { serialNumber: serial }, data: msg === "reachable" ? { lastPollError: null, lastPolledAt: new Date() } : { lastPollError: msg || "The office PC cannot reach the terminal.", lastPolledAt: new Date() } }).catch(() => undefined);
        return ok(res);
    }

    if (table !== "ATTLOG") {
        const body = typeof req.body === "string" ? req.body : "";
        if (serial && (table === "USERINFO" || /^USER\b/im.test(body))) {
            const users = parseUserinfoBody(body);
            if (users.length) {
                try {
                    const r = await ingestDeviceUsers({ deviceSerial: serial, users });
                    console.log(`[iclock] ${serial} USERINFO: ${JSON.stringify(r)}`);
                } catch (err) {
                    console.error(`[iclock] userinfo ingest failed for ${serial}:`, err);
                }
            }
        }
        return ok(res); // OPERLOG / ATTPHOTO / etc - acknowledged
    }

    const resolved = await resolveDevice(serial);
    const body = typeof req.body === "string" ? req.body : "";
    const { parsed, skipped } = parseAttlogBody(body);

    // The terminal sends its punches itself. Lines from the old office-PC program are refused, so one punch can never
    // arrive twice in two layouts. Past punches already stored stay as they are.
    if (parsed.length && (await PolicyConfigService.get<boolean>("biometric.terminal_only").catch(() => true)) !== false && !parsed.some((x) => fromTerminalItself(x.rawLine))) {
        console.warn(`[iclock] ${serial} refused ${parsed.length} line(s) from the old office program`);
        return res.set("Content-Type", "text/plain").status(403).send("REFUSED: the terminal sends its punches itself");
    }

    if (!resolved) {
        // Wholly unknown serial. Still 200 so the device stops retrying.
        return ok(res, `OK: ${parsed.length}`);
    }

    try {
        const result = await ingestPunches({ deviceSerial: serial, events: parsed, skipped, fold: resolved.fold });
        await recordClockSkew(resolved.device.id, parsed);
        if (result.stored > 0) await clearIssue(serial);
        console.log(`[iclock] ${serial} ATTLOG${resolved.fold ? "" : " (inactive, stored not folded)"}: ${JSON.stringify(result)}`);
        return ok(res, `OK: ${result.stored + result.duplicates}`);
    } catch (err) {
        console.error(`[iclock] ingest failed for ${serial}:`, err);
        // The raw batch was NOT stored - return an error so the device
        // resends (the dedupe key makes the resend safe).
        return res.set("Content-Type", "text/plain").status(500).send("ERROR");
    }
});

// Serials we have already asked to dump their roster this process. Once
// hr_biometric_device_users has rows for a device we stop asking, so a
// restart re-asks only devices we still know nothing about.
/** GET /iclock/getrequest - device polls for server-issued commands. The
 * only command we ever issue is a one-off "dump your user roster" for a
 * device whose users we have not captured yet (or that HR asked to re-pull). */
router.get(p("/iclock/getrequest"), async (req: Request, res: Response) => {
    if (!keyOk(req)) return ok(res);
    const serial = getSerial(req);
    if (serial) {
        // Changes asked for in the product (add, rename, delete a person) go out on the terminal's own check-in.
        const lines = await pushLinesFor(serial).catch(() => [] as string[]);
        if (lines.length) { console.log(`[iclock] ${serial} sending ${lines.length} people change(s)`); return ok(res, lines.join("\n")); }
        const send = await shouldRequestRoster(
            serial,
            async () => (await prisma.biometricDeviceUser.count({ where: { deviceSerial: serial } })) > 0,
        );
        if (send) {
            const cmdId = Date.now();
            console.log(`[iclock] ${serial} issuing DATA QUERY USERINFO (cmd ${cmdId})`);
            return ok(res, `C:${cmdId}:DATA QUERY USERINFO`);
        }
    }
    return ok(res);
});

/** POST /iclock/devicecmd - command execution results. Acknowledge. */
router.post(p("/iclock/devicecmd"), async (req: Request, res: Response) => {
    if (!keyOk(req)) return ok(res);
    const serial = getSerial(req);
    if (serial && typeof req.body === "string") await reportPushResults(serial, req.body).catch((e) => console.error("[iclock] command result:", e));
    return ok(res);
});

/** Some firmwares probe these. */
router.get(p("/iclock/ping"), (_req: Request, res: Response) => ok(res));
router.get(p("/iclock/fdata"), (_req: Request, res: Response) => ok(res));

/**
 * The office agent asks for people changes made in the product, and reports how each went. Unlike the terminal's own
 * paths these never answer "OK" to a bad key: a wrong key or an unknown serial gets 403 and nothing.
 */
async function agentDevice(req: Request, res: Response): Promise<string | null> {
    const serial = getSerial(req);
    const known = serial && keyOk(req, true) ? await prisma.biometricDevice.findUnique({ where: { serialNumber: serial } }) : null;
    if (!known) { res.status(403).json({ success: false }); return null; }
    return serial;
}
router.get(p("/iclock/commands"), async (req: Request, res: Response) => {
    const serial = await agentDevice(req, res);
    if (serial) res.json({ commands: await pendingFor(serial) });
});
router.post(p("/iclock/commands/result"), async (req: Request, res: Response) => {
    const serial = await agentDevice(req, res);
    if (!serial) return;
    try {
        const b = JSON.parse(typeof req.body === "string" ? req.body : "{}") as { id?: unknown; ok?: unknown; error?: unknown };
        res.json({ success: await reportResult(serial, b.id, b.ok === true, b.error) });
    } catch (e) {
        res.status(e instanceof DeviceCommandError || e instanceof SyntaxError ? 400 : 500).json({ success: false });
    }
});

export default router;
