import prisma from "../prisma/client";
import { AuditService } from "./audit.service";

export class DeviceCommandError extends Error {}

export type DeviceCommand = {
    id: string; device_serial: string; kind: "RENAME" | "ADD"; user_code: string; name: string;
    status: "PENDING" | "DONE" | "FAILED"; error: string | null; requested_by: string; requested_at: Date; finished_at: Date | null;
};

// The terminal keeps a name in 24 bytes (8 on older firmware), so the limit is in bytes, not letters.
export const NAME_BYTES = 24;
const CODE = /^[0-9]{1,9}$/;
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;

export function cleanCode(v: unknown): string {
    const s = String(v ?? "").trim();
    if (!CODE.test(s)) throw new DeviceCommandError("The code must be 1 to 9 digits.");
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

export async function createCommand(input: { serial: string; kind: unknown; code: unknown; name: unknown; empno: string | null; userId?: number }): Promise<DeviceCommand> {
    const kind = input.kind === "RENAME" || input.kind === "ADD" ? input.kind : null;
    if (!kind) throw new DeviceCommandError("kind must be RENAME or ADD.");
    const code = cleanCode(input.code);
    const name = cleanName(input.name);
    const device = await prisma.biometricDevice.findUnique({ where: { serialNumber: input.serial } });
    if (!device) throw new DeviceCommandError("Unknown terminal.");
    const known = await prisma.biometricDeviceUser.findFirst({ where: { deviceSerial: input.serial, deviceUserId: code } });
    if (kind === "RENAME" && !known) throw new DeviceCommandError("That person is not on the terminal.");
    if (kind === "ADD" && known) throw new DeviceCommandError("That code is already on the terminal. Use Edit name.");
    const busy = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int as n from hr_device_commands where device_serial = ${input.serial} and user_code = ${code} and status = 'PENDING'`;
    if (busy[0].n > 0) throw new DeviceCommandError("A change for this person is already waiting.");
    const rows = await prisma.$queryRaw<DeviceCommand[]>`insert into hr_device_commands (device_serial, kind, user_code, name, requested_by) values (${input.serial}, ${kind}, ${code}, ${name}, ${actor({ empno: input.empno, userId: input.userId })}) returning *`;
    await AuditService.logAction({
        userId: input.userId, action: kind === "ADD" ? "Asked to add a person to the terminal" : "Asked to rename a person on the terminal", moduleName: "HRMS.Attendance",
        entityType: "DeviceCommand", recordId: rows[0].id, previousValue: { name: known?.name ?? null }, newValue: { serial: input.serial, code, name },
    } as never);
    return rows[0];
}

export async function listCommands(serial?: string): Promise<DeviceCommand[]> {
    return serial
        ? prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands where device_serial = ${serial} order by requested_at desc limit 100`
        : prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands order by requested_at desc limit 100`;
}

/** What the office agent should do now (oldest first). */
export async function pendingFor(serial: string): Promise<{ id: string; kind: string; code: string; name: string }[]> {
    const rows = await prisma.$queryRaw<DeviceCommand[]>`select * from hr_device_commands where device_serial = ${serial} and status = 'PENDING' order by requested_at asc limit 20`;
    return rows.map((r) => ({ id: r.id, kind: r.kind, code: r.user_code, name: r.name }));
}

/** The agent says how a command went. A success also updates the people list the product shows. */
export async function reportResult(serial: string, id: unknown, ok: unknown, error: unknown): Promise<boolean> {
    const cid = String(id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(cid)) throw new DeviceCommandError("Bad id.");
    const msg = ok ? null : String(error ?? "Failed").slice(0, 300);
    const rows = await prisma.$queryRaw<DeviceCommand[]>`update hr_device_commands set status = ${ok ? "DONE" : "FAILED"}, error = ${msg}, finished_at = now() where id = ${cid} and device_serial = ${serial} and status = 'PENDING' returning *`;
    const r = rows[0];
    if (!r) return false;
    if (ok) {
        await prisma.biometricDeviceUser.upsert({
            where: { deviceSerial_deviceUserId: { deviceSerial: serial, deviceUserId: r.user_code } },
            update: { name: r.name, lastSeenAt: new Date() },
            create: { deviceSerial: serial, deviceUserId: r.user_code, name: r.name, privilege: "0", rawLine: `product:${r.kind}` },
        });
    }
    await AuditService.logAction({
        action: ok ? `Terminal ${r.kind === "ADD" ? "person added" : "name changed"}` : "Terminal change failed", moduleName: "HRMS.Attendance",
        entityType: "DeviceCommand", recordId: r.id, newValue: { serial, code: r.user_code, name: r.name, error: msg },
    } as never);
    return true;
}
