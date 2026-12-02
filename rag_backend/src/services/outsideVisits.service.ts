import prisma from "../prisma/client";

/**
 * How long a person stayed at an outside place: from a phone In made away from the office to their next punch the same
 * day, or until the phone saw them move about 50 m away (or lose location). Only a distance is kept, never a trail.
 */
export interface Visit { id: string; empNo: string; at: Date; place: string | null; note: string; outAt: Date | null; outBy: "Phone" | "Device" | null; minutes: number | null; gapMinutes: number | null; back: "OUT" | "IN" | "LEFT" | "LOST" | null }

export interface AwayPunch { id: string; employee_id: string; at: Date; result: string; direction?: "IN" | "OUT"; office: boolean; place: string | null; note: string }

const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export async function outsideVisits(punches: AwayPunch[]): Promise<Visit[]> {
    const starts = punches.filter((p) => !p.office && p.direction === "IN" && (p.result === "RECORDED" || p.result === "APPROVED"));
    if (!starts.length) return [];
    const from = new Date(Math.min(...starts.map((s) => s.at.getTime())));
    const all = await prisma.biometricPunch.findMany({
        where: { employeeId: { in: [...new Set(starts.map((s) => s.employee_id))] }, punchAt: { gt: from } },
        select: { employeeId: true, punchAt: true, deviceSerial: true, deviceStatus: true },
        orderBy: { punchAt: "asc" },
    });
    const events = await prisma.$queryRaw<{ employee_id: string; at: Date; kind: string }[]>`select employee_id, at, kind from hr_phone_presence where employee_id = any(${[...new Set(starts.map((s) => s.employee_id))]}) and at > ${from} order by at asc`;
    return starts.map((s) => {
        // A second reading within a minute is the same punch.
        const next = all.find((p) => p.employeeId === s.employee_id && p.punchAt.getTime() > s.at.getTime() + 60_000 && istDay(p.punchAt) === istDay(s.at));
        // The phone saw them move away from the place before the next punch: that is when the visit ended.
        const left = events.find((e) => e.employee_id === s.employee_id && e.at.getTime() > s.at.getTime() && istDay(e.at) === istDay(s.at) && (!next || e.at < next.punchAt));
        // Time from leaving this place to the next punch anywhere (the next place, or back at the office): travel, or a stop nobody punched for.
        const gap = (end: Date | undefined, from: Date) => (end ? Math.round((end.getTime() - from.getTime()) / 60_000) : null);
        if (left) return { id: s.id, empNo: s.employee_id, at: s.at, place: s.place, note: s.note, outAt: left.at, outBy: "Phone" as const, minutes: Math.round((left.at.getTime() - s.at.getTime()) / 60_000), gapMinutes: gap(next?.punchAt, left.at), back: left.kind === "LEFT" ? "LEFT" as const : "LOST" as const };
        const back = !next ? null : next.deviceStatus === "0" ? "IN" : "OUT";
        return {
            id: s.id, empNo: s.employee_id, at: s.at, place: s.place, note: s.note,
            outAt: next?.punchAt ?? null,
            outBy: next ? (next.deviceSerial === "PHONE" ? "Phone" : "Device") : null,
            minutes: next ? Math.round((next.punchAt.getTime() - s.at.getTime()) / 60_000) : null,
            gapMinutes: null,
            back,
        };
    });
}
