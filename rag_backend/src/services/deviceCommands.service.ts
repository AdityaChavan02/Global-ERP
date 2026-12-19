import prisma from "../prisma/client";
import { AuditService } from "./audit.service";

export class DeviceCommandError extends Error {}

export const KINDS = ["RENAME", "ADD", "SET_PRIVILEGE", "SET_CARD", "BLOCK", "UNBLOCK", "DELETE", "SET_CLOCK"] as const;
export type Kind = (typeof KINDS)[number];
/** Changes only the product makes (nothing is sent to the terminal). */
const PRODUCT_SIDE: Kind[] = ["BLOCK", "UNBLOCK"];
/** Terminal privilege levels: 0 normal, 2 enroller, 6 manager, 14 administrator. */
export const PRIVILEGES = ["0", "2", "6", "14"];
export const MAX_TRIES = 3;

export type DeviceCommand = {
    id: string; device_serial: string; kind: Kind; user_code: string; name: string; value: string | null; attempts: number; retry_at: Date | null;
    status: "PENDING" | "DONE" | "FAILED"; error: string | null; requested_by: string; requested_at: Date; finished_at: Date | null;
};

// The terminal keeps a name in 24 bytes (8 on older firmware), so the limit is in bytes, not letters.
export const NAME_BYTES = 24;
const CODE = /^[0-9]{1,9}$/;
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;

export function cleanCode(v: unknown): string {
    const s = String(v ?? "").trim();
    if (!CODE.test(s)) throw new DeviceCommandError("The code needs to be 1 to 9 digits.");
    return String(Number(s));
}
export function cleanName(v: unknown): string {
    const s = String(v ?? "").replace(/\s+/g, " ").trim();
    if (!s) throw new DeviceCommandError("Give a name.");
    if (!NAME.test(s)) throw new DeviceCommandError("A name may have only letters, spaces, dots, hyphens and apostrophes.");
    if (Buffer.byteLength(s, "utf8") > NAME_BYTES) throw new DeviceCommandError("That name is too long for the terminal. Shorten it.");
    return s;
}

const actor = (a: { empno: string | null; userId?: number }) => a.empno ?? String(a.userId ?? "unknown");

const LABEL: Record<Kind, string> = {
    RENAME: "rename a person on the terminal", ADD: "add a person to the terminal", SET_PRIVILEGE: "change a person's privilege on the terminal",
    SET_CARD: "set a person's card number on the terminal", BLOCK: "block a person's punches", UNBLOCK: "unblock a person's punches",
    DELETE: "delete a person from the terminal", SET_CLOCK: "set the terminal clock",
};

export async function createCommand(input: { serial: string; kind: unknown; code?: unknown; name?: unknown; value?: unknown; confirm?: unknown; empno: string | null; userId?: number; auto?: boolean }): Promise<DeviceCommand> {
    const kind = (KINDS as readonly string[]).includes(String(input.kind)) ? (input.kind as Kind) : null;
    if (!kind) throw new DeviceCommandError("Unknown kind of change.");
    const device = await prisma.biometricDevice.findUnique({ where: { serialNumber: input.serial } });
    if (!device) throw new DeviceCommandError("Unknown terminal.");

    const code = kind === "SET_CLOCK" ? "0" : cleanCode(input.code);
    const known = kind === "SET_CLOCK" ? null : await prisma.biometricDeviceUser.findFirst({ where: { deviceSerial: input.serial, deviceUserId: code } });
    let name = "";
    let value: string | null = null;
    if (kind === "RENAME" || kind === "ADD") name = cleanName(input.name);
    else name = known?.name ?? (kind === "SET_CLOCK" ? "Terminal clock" : code);
    if (kind === "RENAME" && !known) throw new DeviceCommandError("That person is not on the terminal.");
    if (kind === "ADD" && known) throw new DeviceCommandError("That code is already on the terminal. Use Edit name.");
    if (["SET_PRIVILEGE", "SET_CARD", "DELETE"].includes(kind) && !known) throw new DeviceCommandError("That person is not on the terminal.");
    if (kind === "SET_PRIVILEGE") {
        value = String(input.value ?? "").trim();
        if (!PRIVILEGES.includes(value)) throw new DeviceCommandError("Privilege needs to be 0 (normal), 2 (enroller), 6 (manager) or 14 (administrator).");
    }
    if (kind === "SET_CARD") {
        value = String(input.value ?? "").trim();
        if (!/^[0-9]{1,10}$/.test(value) || Number(value) > 4294967295) throw new DeviceCommandError("A card number is up to 10 digits. Use 0 to clear it.");
        value = String(Number(value));
    }
    if (kind === "DELETE" && String(input.confirm ?? "") !== code) throw new DeviceCommandError("To delete, type the person's code to confirm.");
    if (PRODUCT_SIDE.includes(kind)) {
        const enr = await prisma.biometricEnrollment.findFirst({ where: { deviceUserId: code, deviceSerial: { in: [input.serial, ""] } } });
        if (!enr) throw new DeviceCommandError("This code is not linked to an employee, so there is nothing to block.");
    }
    const busy = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int as n from hr_device_commands where device_serial = ${input.serial} and user_code = ${code} and status = 'PENDING'`;
    if (busy[0].n > 0) throw new DeviceCommandError(kind === "SET_CLOCK" ? "The clock is already waiting to be set." : "A change for this person is already waiting.");

    const status = PRODUCT_SIDE.includes(kind) ? "DONE" : "PENDING";
    const rows = await prisma.$queryRaw<DeviceCommand[]>`insert into hr_device_commands (device_serial, kind, user_code, name, value, status, finished_at, requested_by) values (${input.serial}, ${kind}, ${code}, ${name}, ${value}, ${status}, ${status === "DONE" ? new Date() : null}, ${input.auto ? "automatic" : actor({ empno: input.empno, userId: input.userId })}) returning *`;
    if (kind === "BLOCK" || kind === "UNBLOCK") {
        await prisma.biometricEnrollment.updateMany({ where: { deviceUserId: code, deviceSerial: { in: [input.serial, ""] } }, data: { isActive: kind === "UNBLOCK" } });
    }
    await AuditService.logAction({
        userId: input.userId, action: `Asked to ${LABEL[kind]}`, moduleName: "HRMS.Attendance",
        entityType: "DeviceCommand", recordId: rows[0].id, previousValue: { name: known?.name ?? null, privilege: known?.privilege ?? null, card: known?.cardNo ?? null }, newValue: { serial: input.serial, code, name, value, automatic: !!input.auto },
    } as never);
    return rows[0];
}

/** When a person is linked to a terminal code that the terminal does not have yet, queue adding them. Never throws. */
export async function queueTerminalAdd(code: string, employeeName: string, empno: string | null): Promise<void> {
    try {
        const device = await prisma.biometricDevice.findFirst({ orderBy: { serialNumber: "asc" } });
        if (!device) return;
        const c = cleanCode(code);
        const known = await prisma.biometricDeviceUser.findFirst({ where: { deviceSerial: device.serialNumber, deviceUserId: c } });
        if (known) return;
        const short = employeeName.replace(/[^\p{L}\p{M} .'-]/gu, "").replace(/\s+/g, " ").trim();
        let n = short;
        while (Buffer.byteLength(n, "utf8") > NAME_BYTES) n = n.slice(0, -1).trim();
        if (!n) return;
        await createCommand({ serial: device.serialNumber, kind: "ADD", code: c, name: n, empno, auto: true });
    } catch { /* the person can still be added from Device users */ }
}

/**
 * When a person is deleted in the product, queue removing them from every terminal that holds their code (name, code and
 * fingerprint or face). Their past punches stay in the product. Never throws: the delete in the product must not fail
 * because of a terminal.
 */
export async function queueTerminalDelete(empno: string, by: string | null): Promise<number> {
    try {
        const enrols = await prisma.biometricEnrollment.findMany({ where: { employeeId: empno }, select: { deviceUserId: true } });
        const codes = new Set<string>();
        for (const e of enrols) { try { codes.add(cleanCode(e.deviceUserId)); } catch { /* not a numeric terminal code */ } }
        if (codes.size === 0) return 0;
        const onTerminals = await prisma.biometricDeviceUser.findMany({ where: { deviceUserId: { in: [...codes] } }, select: { deviceSerial: true, deviceUserId: true } });
        let queued = 0;
        for (const t of onTerminals) {
            try { await createCommand({ serial: t.deviceSerial, kind: "DELETE", code: t.deviceUserId, confirm: t.deviceUserId, empno: by, auto: true }); queued++; } catch { /* already waiting, or terminal unknown */ }
        }
        return queued;
    } catch { return 0; }
}

// ---- The same changes, sent through the terminal's own check-in (ADMS push) instead of the office agent ----

/** Kinds a terminal can do through push. The clock is left to the agent. */
const PUSH_KINDS = ["ADD", "RENAME", "SET_PRIVILEGE", "SET_CARD", "DELETE"];
/** The terminal wants a number as the command id: the first 7 hex digits of ours (28 bits, so it fits in an int). */
export const pushId = (uuid: string): number => parseInt(uuid.replace(/-/g, "").slice(0, 7), 16);

type Known = { name: string | null; privilege: string | null; cardNo: string | null } | null;

/** One command line for the terminal, or null when this kind is not done through push. */
export function pushLine(c: { id: string; kind: string; user_code: string; name: string; value: string | null }, known: Known): string | null {
    const id = pushId(c.id);
    if (c.kind === "DELETE") return `C:${id}:DATA DELETE USERINFO PIN=${c.user_code}`;
    if (!PUSH_KINDS.includes(c.kind)) return null;
    const pri = c.kind === "SET_PRIVILEGE" ? c.value ?? "0" : known?.privilege ?? "0";
    const card = c.kind === "SET_CARD" ? (c.value === "0" ? "" : c.value ?? "") : known?.cardNo ?? "";
    const name = c.kind === "RENAME" || c.kind === "ADD" ? c.name : known?.name ?? c.name;
    return `C:${id}:DATA UPDATE USERINFO PIN=${c.user_code}	Name=${name}	Pri=${pri}	Passwd=	Card=${card}	Grp=1	TZ=0000000100000000	Verify=0`;
}

/**
 * The changes waiting for this terminal, as command lines for its next check-in. Each is held back for 3 minutes once sent
 * (so the agent and a second check-in do not repeat it) and given up after MAX_TRIES sends without an answer.
 */
export async function pushLinesFor(serial: string): Promise<string[]> {
    await prisma.$executeRaw`update hr_device_commands set status = 'FAILED', error = 'The terminal did not confirm it.', finished_at = now()
        where device_serial = ${serial} and status = 'PENDING' and attempts >= ${MAX_TRIES} and retry_at is not null and retry_at <= now()`;
    const rows = await prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands where device_serial = ${serial} and status = 'PENDING'
        and kind = any(${PUSH_KINDS}) and attempts < ${MAX_TRIES} and (retry_at is null or retry_at <= now()) order by requested_at limit 10`;
    const lines: string[] = [];
    for (const r of rows) {
        const known = await prisma.biometricDeviceUser.findFirst({ where: { deviceSerial: serial, deviceUserId: r.user_code }, select: { name: true, privilege: true, cardNo: true } });
        const line = pushLine(r, known);
        if (!line) continue;
        await prisma.$executeRaw`update hr_device_commands set attempts = attempts + 1, retry_at = now() + interval '3 minutes' where id = ${r.id}`;
        lines.push(line);
    }
    return lines;
}

/** What the terminal says about the commands it ran: lines like ID=123&Return=0&CMD=DATA. A negative Return is a failure. */
export async function reportPushResults(serial: string, body: string): Promise<number> {
    let n = 0;
    for (const line of body.split(/\r?\n/)) {
        const m = /(?:^|&)ID=(\d+)(?:&|$)/.exec(line);
        const ret = /(?:^|&)Return=(-?\d+)/.exec(line);
        if (!m || !ret) continue;
        const hex = Number(m[1]).toString(16).padStart(7, "0");
        const found = await prisma.$queryRaw<{ id: string }[]>`select id::text as id from hr_device_commands where device_serial = ${serial} and status = 'PENDING' and replace(id::text, '-', '') like ${hex + "%"} limit 1`;
        if (!found[0]) continue; // a command that is not one of ours (for example the user-list request)
        const okRet = Number(ret[1]) >= 0;
        if (await reportResult(serial, found[0].id, okRet, okRet ? null : `The terminal answered ${ret[1]}.`)) n++;
    }
    return n;
}

/** Put a failed change back in the queue as a fresh one. */
export async function retryCommand(id: unknown, actorInfo: { empno: string | null; userId?: number }): Promise<DeviceCommand> {
    const cid = String(id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(cid)) throw new DeviceCommandError("Bad id.");
    const old = (await prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands where id = ${cid}`)[0];
    if (!old || old.status !== "FAILED") throw new DeviceCommandError("Only a failed change can be tried again.");
    const busy = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int as n from hr_device_commands where device_serial = ${old.device_serial} and user_code = ${old.user_code} and status = 'PENDING'`;
    if (busy[0].n > 0) throw new DeviceCommandError("A change for this person is already waiting.");
    const rows = await prisma.$queryRaw<DeviceCommand[]>`insert into hr_device_commands (device_serial, kind, user_code, name, value, requested_by) values (${old.device_serial}, ${old.kind}, ${old.user_code}, ${old.name}, ${old.value}, ${actor(actorInfo)}) returning *`;
    await AuditService.logAction({ userId: actorInfo.userId, action: "Tried a didn't go through terminal change again.", moduleName: "HRMS.Attendance", entityType: "DeviceCommand", recordId: rows[0].id, newValue: { was: old.id } } as never);
    return rows[0];
}

export async function listCommands(serial?: string): Promise<DeviceCommand[]> {
    return serial
        ? prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands where device_serial = ${serial} order by requested_at desc limit 100`
        : prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands order by requested_at desc limit 100`;
}

/** What the office agent should do now (oldest first). A change waiting for its next try is held back until then. */
export async function pendingFor(serial: string): Promise<{ id: string; kind: string; code: string; name: string; value: string | null }[]> {
    const rows = await prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands where device_serial = ${serial} and status = 'PENDING' and (retry_at is null or retry_at <= now()) order by requested_at asc limit 20`;
    return rows.map((r) => ({ id: r.id, kind: r.kind, code: r.user_code, name: r.name, value: r.value }));
}

/** The agent says how a command went. A success also updates the people list the product shows. */
export async function reportResult(serial: string, id: unknown, ok: unknown, error: unknown): Promise<boolean> {
    const cid = String(id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(cid)) throw new DeviceCommandError("Bad id.");
    const msg = ok ? null : String(error ?? "Failed").slice(0, 300);
    // A failure is tried again a few minutes later, up to MAX_TRIES times in all; only then is it left as failed.
    const rows = ok
        ? await prisma.$queryRaw<DeviceCommand[]>`update hr_device_commands set status = 'DONE', error = null, attempts = attempts + 1, retry_at = null, finished_at = now() where id = ${cid} and device_serial = ${serial} and status = 'PENDING' returning *`
        : await prisma.$queryRaw<DeviceCommand[]>`update hr_device_commands set attempts = attempts + 1, error = ${msg},
            status = case when attempts + 1 >= ${MAX_TRIES} then 'FAILED' else 'PENDING' end,
            retry_at = case when attempts + 1 >= ${MAX_TRIES} then null else now() + (attempts + 1) * interval '2 minutes' end,
            finished_at = case when attempts + 1 >= ${MAX_TRIES} then now() else null end
            where id = ${cid} and device_serial = ${serial} and status = 'PENDING' returning *`;
    const r = rows[0];
    if (!r) return false;
    if (ok) {
        const where = { deviceSerial_deviceUserId: { deviceSerial: serial, deviceUserId: r.user_code } };
        if (r.kind === "DELETE") {
            // Only the terminal's list of people changes: no employee, punch or attendance row is touched.
            await prisma.biometricDeviceUser.deleteMany({ where: { deviceSerial: serial, deviceUserId: r.user_code } });
        } else if (r.kind === "SET_PRIVILEGE") {
            await prisma.biometricDeviceUser.updateMany({ where: { deviceSerial: serial, deviceUserId: r.user_code }, data: { privilege: r.value } });
        } else if (r.kind === "SET_CARD") {
            await prisma.biometricDeviceUser.updateMany({ where: { deviceSerial: serial, deviceUserId: r.user_code }, data: { cardNo: r.value === "0" ? null : r.value } });
        } else if (r.kind === "RENAME" || r.kind === "ADD") {
            await prisma.biometricDeviceUser.upsert({
                where,
                update: { name: r.name, lastSeenAt: new Date() },
                create: { deviceSerial: serial, deviceUserId: r.user_code, name: r.name, privilege: "0", rawLine: `product:${r.kind}` },
            });
        }
    }
    const done = ok || r.status === "FAILED";
    if (done) {
        await AuditService.logAction({
            action: ok ? `Terminal change done: ${LABEL[r.kind]}` : "Terminal change didn't go through.", moduleName: "HRMS.Attendance",
            entityType: "DeviceCommand", recordId: r.id, newValue: { serial, kind: r.kind, code: r.user_code, name: r.name, error: msg, attempts: r.attempts },
        } as never);
    }
    return true;
}
