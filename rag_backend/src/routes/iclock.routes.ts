import { Router, Request, Response } from "express";
import express from "express";
import prisma from "../prisma/client";
import {
    parseAttlogBody,
    ingestPunches,
    parseUserinfoBody,
    ingestDeviceUsers,
} from "../services/biometricAttendance.service";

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

// The device sends text/plain (often with no charset); parse any body as text.
router.use(express.text({ type: () => true, limit: "5mb" }));

const ADMS_KEY = process.env.ESSL_ADMS_KEY || "";
const AUTOREGISTER = /^(1|true|yes)$/i.test(process.env.ESSL_ADMS_AUTOREGISTER || "");

function ok(res: Response, body = "OK") {
    res.set("Content-Type", "text/plain").status(200).send(body);
}

function getSerial(req: Request): string {
    const sn = req.query.SN ?? req.query.sn;
    return (Array.isArray(sn) ? sn[0] : sn ?? "").toString().trim();
}

function keyOk(req: Request): boolean {
    if (!ADMS_KEY) return true;
    const k = (req.query.pushcommkey ?? req.query.key ?? req.get("X-ADMS-Key") ?? "").toString();
    return k === ADMS_KEY;
}

/**
 * Resolve the device row for this request. Returns null (caller should still
 * reply OK, but drop the data) for an unknown or inactive serial.
 */
async function resolveDevice(serial: string) {
    if (!serial) return null;
    let device = await prisma.biometricDevice.findUnique({ where: { serialNumber: serial } });
    if (!device && AUTOREGISTER) {
        device = await prisma.biometricDevice.create({
            data: { serialNumber: serial, name: `Auto-registered ${serial}`, isActive: false },
        });
        console.warn(`[iclock] auto-registered new device ${serial} (inactive - activate it in HR to start ingesting)`);
    }
    if (!device) {
        console.warn(`[iclock] punch push from unregistered device SN=${serial}; ignored`);
        return null;
    }
    if (!device.isActive) {
        console.warn(`[iclock] push from inactive device SN=${serial}; ignored`);
        await prisma.biometricDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
        return null;
    }
    await prisma.biometricDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
    return device;
}

/**
 * GET /iclock/cdata - device handshake. The response is the device config
 * registry; the important lines are Stamp resets and the transfer flags
 * that switch real-time attendance push on.
 */
router.get(p("/iclock/cdata"), async (req: Request, res: Response) => {
    const serial = getSerial(req);
    if (!keyOk(req)) return ok(res); // never 401 - just don't configure it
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
    if (!keyOk(req)) return ok(res);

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

    const device = await resolveDevice(serial);
    const body = typeof req.body === "string" ? req.body : "";
    const { parsed, skipped } = parseAttlogBody(body);

    if (!device) {
        // Registered? no. Still 200 so the device stops retrying this batch.
        return ok(res, `OK: ${parsed.length}`);
    }

    try {
        const result = await ingestPunches({ deviceSerial: serial, events: parsed, skipped });
        console.log(`[iclock] ${serial} ATTLOG: ${JSON.stringify(result)}`);
        return ok(res, `OK: ${result.stored + result.duplicates}`);
    } catch (err) {
        console.error(`[iclock] ingest failed for ${serial}:`, err);
        // Reply OK anyway if nothing was lost would be wrong here - the batch
        // was NOT stored, so ask the device to resend by returning an error.
        return res.set("Content-Type", "text/plain").status(500).send("ERROR");
    }
});

// Serials we have already asked to dump their roster this process. Once
// hr_biometric_device_users has rows for a device we stop asking, so a
// restart re-asks only devices we still know nothing about.
const rosterRequested = new Set<string>();

/** GET /iclock/getrequest - device polls for server-issued commands. The
 * only command we ever issue is a one-off "dump your user roster" for a
 * device whose users we have not captured yet. */
router.get(p("/iclock/getrequest"), async (req: Request, res: Response) => {
    if (!keyOk(req)) return ok(res);
    const serial = getSerial(req);
    if (serial && !rosterRequested.has(serial)) {
        const known = await prisma.biometricDeviceUser.count({ where: { deviceSerial: serial } });
        if (known === 0) {
            rosterRequested.add(serial);
            const cmdId = Date.now();
            console.log(`[iclock] ${serial} issuing DATA QUERY USERINFO (cmd ${cmdId})`);
            return ok(res, `C:${cmdId}:DATA QUERY USERINFO`);
        }
        rosterRequested.add(serial);
    }
    return ok(res);
});

/** POST /iclock/devicecmd - command execution results. Acknowledge. */
router.post(p("/iclock/devicecmd"), (req: Request, res: Response) => {
    return ok(res);
});

/** Some firmwares probe these. */
router.get(p("/iclock/ping"), (_req: Request, res: Response) => ok(res));
router.get(p("/iclock/fdata"), (_req: Request, res: Response) => ok(res));

export default router;
