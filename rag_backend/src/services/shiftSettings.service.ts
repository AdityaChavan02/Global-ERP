import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * The office shift lives in three places that different parts of the product read: Company Settings (the organisation
 * record), the standard shift keys and the "Office staff" shift keys in Policy Configuration. Whichever one is changed,
 * the others follow here, so every screen and every calculation sees the same shift. The minimum daily hours follow
 * from the shift (end - start - grace) unless that value was set on purpose.
 */
const mins = (hhmm: string) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const SHIFT_KEYS = [
    "attendance.class.office.start_time", "attendance.class.office.end_time",
    "attendance.shift.start_time", "attendance.shift.end_time", "attendance.shift.grace_minutes", "attendance.shift.min_daily_hours",
];

export async function propagateShiftSettings(changed: Record<string, unknown>, organizationId: string = DEFAULT_ORG_ID): Promise<boolean> {
    if (!SHIFT_KEYS.some((k) => k in changed)) return false;
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { defaultShiftStartTime: true, defaultShiftEndTime: true, defaultGraceMinutes: true, defaultMinDailyHours: true } });
    const pickTime = (...keys: string[]) => { for (const k of keys) if (typeof changed[k] === "string" && HHMM.test(changed[k] as string)) return changed[k] as string; return undefined; };
    const start = pickTime("attendance.class.office.start_time", "attendance.shift.start_time") ?? org?.defaultShiftStartTime ?? "09:30";
    const end = pickTime("attendance.class.office.end_time", "attendance.shift.end_time") ?? org?.defaultShiftEndTime ?? "18:00";
    const grace = typeof changed["attendance.shift.grace_minutes"] === "number" ? (changed["attendance.shift.grace_minutes"] as number) : (org?.defaultGraceMinutes ?? 15);
    let min = typeof changed["attendance.shift.min_daily_hours"] === "number" ? (changed["attendance.shift.min_daily_hours"] as number) : undefined;
    if (min === undefined) min = Math.round(((mins(end) - mins(start) - grace) / 60) * 100) / 100;
    const values: Record<string, unknown> = {
        "attendance.class.office.start_time": start, "attendance.class.office.end_time": end,
        "attendance.shift.start_time": start, "attendance.shift.end_time": end,
        "attendance.shift.grace_minutes": grace, "attendance.shift.min_daily_hours": min,
    };
    for (const [key, value] of Object.entries(values)) {
        await prisma.policyConfig.upsert({
            where: { organizationId_key: { organizationId, key } },
            create: { key, value: value as never, organizationId, updatedBy: "shift sync" },
            update: { value: value as never },
        });
    }
    await prisma.organization.update({ where: { id: organizationId }, data: { defaultShiftStartTime: start, defaultShiftEndTime: end, defaultGraceMinutes: grace, defaultMinDailyHours: min } });
    return true;
}
