import { reconciledMonths } from "./reconciledMonths.service";
import prisma from "../prisma/client";
import { graceMapFor } from "./lateStay.service";
import { PolicyConfigService } from "./policyConfig.service";
import { customShiftOf, nightArrivalFrom, setCustomShortfallMinutes } from "../utils/customShift";
import { wholeMonths } from "../utils/monthRange";
import { istWeekday, parseFullOvertimeDays } from "../utils/payrollRules";
import {
    classifyOfficeMonth, applyLongShiftFullDay,
    hhmmToMinutes,
    OfficePenaltyRules,
    PenaltyKind,
} from "../utils/attendancePenaltyRules";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DEFAULT_ORG_ID = "default-org";

/** India calendar date (YYYY-MM-DD) of an instant. Independent of the server's zone. */
export function istDateKey(instant: Date): string {
    return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** First and last instant of the India calendar month that contains `instant`. */
export function monthRangeOf(instant: Date): { from: Date; to: Date } {
    const [y, m] = istDateKey(instant).split("-").map(Number);
    return {
        from: new Date(Date.UTC(y, m - 1, 1) - IST_OFFSET_MS),
        to: new Date(Date.UTC(y, m, 1) - IST_OFFSET_MS - 1),
    };
}

/** Scheduled hours of a shift class from Policy Configuration (end before start means it crosses midnight). */
async function classLengthHours(key: "office" | "housekeeping" | "operator_day", fallback: [string, string]): Promise<number> {
    const [s, e] = await Promise.all([
        PolicyConfigService.get<string>(`attendance.class.${key}.start_time`),
        PolicyConfigService.get<string>(`attendance.class.${key}.end_time`),
    ]);
    const ok = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? "");
    const a = hhmmToMinutes(ok(s) ? s : fallback[0]);
    const b = hhmmToMinutes(ok(e) ? e : fallback[1]);
    return (b > a ? b - a : b + 24 * 60 - a) / 60;
}

/** Employee numbers paid on hours worked like contract workers although on the company payroll (Policy Configuration). */
export async function hoursBasedEmpnos(): Promise<Set<string>> {
    const raw = await PolicyConfigService.get<string>("attendance.hours_based_empnos");
    return new Set(String(raw ?? "").split(",").map((x) => x.trim()).filter(Boolean));
}

export async function officeRules(): Promise<OfficePenaltyRules & { officeStart: number; grace: number; officeMinFull: number }> {
    const [org, cutoff, freeMinor, minFull, allowance, shortLeaveCut, freeAfterCutoff, graceMin] = await Promise.all([
        prisma.organization.findUnique({
            where: { id: DEFAULT_ORG_ID },
            select: { defaultShiftStartTime: true, defaultGraceMinutes: true },
        }),
        PolicyConfigService.get<string>("attendance.late.cutoff_time"),
        PolicyConfigService.get<number>("attendance.late.free_minor_days"),
        PolicyConfigService.get<string>("attendance.class.office.full_day_min_time"),
        PolicyConfigService.get<number>("attendance.short_day.monthly_allowance"),
        PolicyConfigService.get<string>("attendance.short_leave.cutoff_time"),
        PolicyConfigService.get<boolean>("attendance.late.free_days_apply_after_cutoff"),
        PolicyConfigService.get<number>("attendance.shift.grace_minutes"),
    ]);
    setCustomShortfallMinutes(await PolicyConfigService.get<number>("attendance.class.custom.full_day_shortfall_minutes"));
    const officeStartPolicy = await PolicyConfigService.get<string>("attendance.class.office.start_time");
    const start = hhmmToMinutes(/^([01]\d|2[0-3]):[0-5]\d$/.test(officeStartPolicy ?? "") ? officeStartPolicy : (org?.defaultShiftStartTime ?? "09:30"));
    const grace = Number.isFinite(graceMin) ? graceMin : (org?.defaultGraceMinutes ?? 15);
    const [extra, halfGrace, officeLen] = await Promise.all([
        PolicyConfigService.get<number>("attendance.half_day.extra_minutes"),
        PolicyConfigService.get<number>("attendance.half_day.grace_minutes"),
        classLengthHours("office", ["09:30", "18:00"]),
    ]);
    const extraMin = Number.isFinite(extra) ? extra : 60;
    return {
        halfDayMinHours: officeLen / 2 + extraMin / 60,
        halfDayGraceMinutes: Number.isFinite(halfGrace) ? halfGrace : 30,
        officeStart: start,
        grace,
        officeMinFull: hhmmToMinutes(minFull) / 60,
        nightShiftFromMinutes: 15 * 60,
        graceEndMinutes: start + grace,
        lateCutoffMinutes: hhmmToMinutes(cutoff),
        freeMinorLateDays: freeMinor,
        minFullHours: hhmmToMinutes(minFull) / 60,
        shortDayAllowance: allowance,
        freeLatesApplyAfterCutoff: freeAfterCutoff !== false,
        shortLeaveCutoffMinutes: hhmmToMinutes(/^([01]\d|2[0-3]):[0-5]\d$/.test(shortLeaveCut ?? "") ? shortLeaveCut : "15:00"),
    };
}

/**
 * A way in with no way out, on a day that is over. A day shift is over at midnight; an evening start (15:00 or
 * later) ends the next morning, so it is given one more day.
 */
export function isMissingPunchOut(
    r: { date: Date; punchIn: Date | null; punchOut: Date | null; punchIn2?: Date | null; punchOut2?: Date | null },
    now: Date = new Date(),
): boolean {
    const open = (r.punchIn && !r.punchOut ? r.punchIn : null) ?? (r.punchIn2 && !r.punchOut2 ? r.punchIn2 : null);
    if (!open) return false;
    const minutes = new Date(open.getTime() + IST_OFFSET_MS);
    const evening = minutes.getUTCHours() >= 15;
    const lastOpenDay = istDateKey(new Date(now.getTime() - (evening ? 24 * 3_600_000 : 0)));
    return istDateKey(r.date) < lastOpenDay;
}

export interface PenaltyChange { employeeId: string; date: string; hours: number | null; from: string; to: string }

/**
 * Re-derive penalties for the given employees. Office staff follow the rules in
 * utils/attendancePenaltyRules; everyone else keeps the older red-day ladder.
 * Office days before `attendance.rules.effective_from` are left as they were,
 * so months already paid do not move. `range` limits the work to the months those dates fall in - never part of one,
 * because the free lates are counted from the first of the month.
 */
export async function recomputePenalties(
    employeeIds: string[],
    range?: { from: Date; to: Date },
    /** Given: nothing is written; every change that would be made is added to the list. */
    preview?: PenaltyChange[],
): Promise<{ changed: number }> {
    if (employeeIds.length === 0) return { changed: 0 };
    const tallied = await reconciledMonths();
    const save = async (r: { id: string; date: Date; penalty: unknown; hoursWorked: number | null }, employeeId: string, data: { penalty: string; isLate?: boolean; isShortHours?: boolean; isRedDay?: boolean }) => {
        if (tallied[istDateKey(r.date).slice(0, 7)]?.[employeeId]) return; // tallied with HR's sheet: closed
        if (preview) preview.push({ employeeId, date: istDateKey(r.date), hours: r.hoursWorked, from: String(r.penalty), to: data.penalty });
        else await prisma.attendanceRecord.update({ where: { id: r.id }, data: data as never });
    };
    const on = async (key: string) => (await PolicyConfigService.get<boolean>(key)) !== false;
    const [lateOn, shortOn, floorOn, excusedOn, missingOutOn, weekOffNoLate, longOn] = await Promise.all([
        on("attendance.late.penalty.enabled"), on("attendance.short_day.penalty.enabled"), on("attendance.half_day.absent_floor.enabled"),
        on("attendance.half_day.excused.enabled"), on("attendance.missing_punch_out.half_day.enabled"), on("attendance.weekly_off.no_late.enabled"),
        on("attendance.long_shift_full_day.enabled"),
    ]);
    const switches = { latePenalty: lateOn, shortPenalty: shortOn, absentFloor: floorOn, noLateOnWeeklyOff: weekOffNoLate, ...(excusedOn ? {} : { shortDayAllowance: 0 }) };
    const [longShiftHours, longMinHours, longPerMonth, longFrom] = await Promise.all([
        PolicyConfigService.get<number>("attendance.long_shift_full_day.shift_hours"),
        PolicyConfigService.get<number>("attendance.long_shift_full_day.min_hours"),
        PolicyConfigService.get<number>("attendance.long_shift_full_day.per_month"),
        PolicyConfigService.get<string>("attendance.long_shift_full_day.from"),
    ]);

    const [freeDays, day4, day5, day6, effectiveFrom, rules, holidays, employees, org] = await Promise.all([
        PolicyConfigService.get<number>("attendance.late_escalation.free_days_per_month"),
        PolicyConfigService.get<string>("attendance.late_escalation.day4_penalty"),
        PolicyConfigService.get<string>("attendance.late_escalation.day5_penalty"),
        PolicyConfigService.get<string>("attendance.late_escalation.day6_plus_penalty"),
        PolicyConfigService.get<string>("attendance.rules.effective_from"),
        officeRules(),
        prisma.holiday.findMany({ where: { type: { in: ["GOVT", "COMPANY"] } }, select: { date: true } }),
        prisma.employee.findMany({
            where: { EMPNO: { in: employeeIds } },
            select: { EMPNO: true, employeeClass: true, contractorId: true, employmentType: true, customShiftStart: true, customShiftEnd: true },
        }),
        prisma.organization.findUnique({ where: { id: DEFAULT_ORG_ID }, select: { weekOffDays: true } }),
    ]);
    const weekOffDays = org?.weekOffDays?.length ? org.weekOffDays : [4];
    const isWeekOff = (key: string) => {
        const dow = new Date(`${key}T00:00:00Z`).getUTCDay();
        return weekOffDays.includes(dow === 0 ? 7 : dow);
    };
    const countsAllRedDays = (await PolicyConfigService.get<boolean>("attendance.late_escalation.counts_all_red_days")) !== false;
    const [excusedFrom, toleranceMinutes, fullOtRaw] = await Promise.all([
        PolicyConfigService.get<string>("attendance.half_day.excused_from"),
        PolicyConfigService.get<number>("attendance.short_day.tolerance_minutes"),
        PolicyConfigService.get<string>("payroll.overtime.full_days"),
    ]);
    const fullOtDays = parseFullOvertimeDays(fullOtRaw);
    const missingOutFrom = (await PolicyConfigService.get<string>("attendance.missing_punch_out.half_day_from")) || "";
    const missingOut = (r: Parameters<typeof isMissingPunchOut>[0]) => missingOutOn && !!missingOutFrom && istDateKey(r.date) >= missingOutFrom && isMissingPunchOut(r);
    const missingInLateOn = (await PolicyConfigService.get<boolean>("attendance.missing_punch_in.counts_as_late")) !== false;
    const hoursBased = await hoursBasedEmpnos();
    // Contract workers, and company-payroll people paid on hours like them, have no late or short-day cuts.
    const contractorIds = new Set(employees.filter((e) => e.contractorId || e.employmentType === "CONTRACTOR_LABOR" || hoursBased.has(e.EMPNO)).map((e) => e.EMPNO));
    const extraMinutes = Number.isFinite(await PolicyConfigService.get<number>("attendance.half_day.extra_minutes")) ? await PolicyConfigService.get<number>("attendance.half_day.extra_minutes") : 60;
    const holidayKeys = new Set(holidays.map((h) => istDateKey(h.date)));
    // Custom-class people follow the same rules measured from their own shift times.
    const customByEmp = new Map<string, ReturnType<typeof customShiftOf>>();
    for (const e of employees) { const c = customShiftOf(e); if (c) customByEmp.set(e.EMPNO, c); }
    const officeIds = new Set(employees.filter((e) => e.employeeClass === "OFFICE_STAFF" || customByEmp.has(e.EMPNO)).map((e) => e.EMPNO));

    const applyLong = (monthRecs: { date: Date; hoursWorked: number | null }[], result: Map<string, { penalty: string; isShortHours: boolean }>) => {
        const days = monthRecs.filter((r) => istDateKey(r.date) >= longFrom)
            .map((r) => ({ hoursWorked: r.hoursWorked, res: result.get(istDateKey(r.date))! }))
            .filter((d) => d.res)
            .map((d) => ({ hoursWorked: d.hoursWorked, penalty: d.res.penalty, isShortHours: d.res.isShortHours, res: d.res }));
        applyLongShiftFullDay(days, longMinHours, longPerMonth);
        for (const d of days) d.res.penalty = d.penalty;
    };

    let changed = 0;
    for (const employeeId of employeeIds) {
        const recs = await prisma.attendanceRecord.findMany({
            where: { employeeId, ...(range ? { date: { gte: wholeMonths(range).from, lte: wholeMonths(range).to } } : {}) },
            orderBy: { date: "asc" },
            select: { id: true, date: true, punchIn: true, punchOut: true, punchIn2: true, punchOut2: true, hoursWorked: true, isLate: true, isShortHours: true, isRedDay: true, penalty: true },
        });

        if (contractorIds.has(employeeId)) {
            // Contractors are paid for the days they work: no lateness penalties.
            for (const r of recs) {
                if (r.penalty !== "NONE") {
                    await save(r, employeeId, { penalty: "NONE" });
                    changed++;
                }
            }
            continue;
        }

        if (officeIds.has(employeeId)) {
            const eligible = recs.filter((r) => istDateKey(r.date) >= effectiveFrom);
            const byMonth = new Map<string, typeof eligible>();
            for (const r of eligible) {
                const month = istDateKey(r.date).slice(0, 7);
                byMonth.set(month, [...(byMonth.get(month) ?? []), r]);
            }
            const custom = customByEmp.get(employeeId);
            const empRules: OfficePenaltyRules = custom
                ? {
                    ...rules,
                    nightShiftFromMinutes: nightArrivalFrom(custom),
                    graceEndMinutes: custom.startMinutes + rules.grace,
                    lateCutoffMinutes: custom.startMinutes + (rules.lateCutoffMinutes - rules.officeStart),
                    minFullHours: custom.minDailyHours,
                    halfDayMinHours: custom.lengthHours / 2 + extraMinutes / 60,
                    shortLeaveCutoffMinutes: custom.startMinutes + ((rules.shortLeaveCutoffMinutes ?? 15 * 60) - rules.officeStart),
                }
                : rules;
            const graceMap = await graceMapFor([employeeId], effectiveFrom || "2000-01-01", "2100-01-01");
            const longShift = longOn && !!custom && custom.lengthHours >= longShiftHours;
            for (const monthRecs of byMonth.values()) {
                const newRules = !!excusedFrom && istDateKey(monthRecs[0].date).slice(0, 7) >= excusedFrom.slice(0, 7);
                const result = classifyOfficeMonth(
                    monthRecs.map((r) => ({
                        key: istDateKey(r.date),
                        // No way-in scan but a way-out scan: counted as arriving just after the grace time.
                        punchIn: r.punchIn ?? (r.punchOut && missingInLateOn ? new Date(new Date(istDateKey(r.date) + "T00:00:00Z").getTime() - IST_OFFSET_MS + (empRules.graceEndMinutes + 1) * 60000) : null),
                        punchOut: r.punchOut2 ?? r.punchOut,
                        hoursWorked: r.hoursWorked,
                        // A weekly off paid fully as overtime is never cut.
                        excluded: holidayKeys.has(istDateKey(r.date)) || (isWeekOff(istDateKey(r.date)) && fullOtDays.get(employeeId) === istWeekday(r.date)),
                        isWeeklyOff: isWeekOff(istDateKey(r.date)),
                        missingPunchOut: missingOut(r),
                        graceMinutes: graceMap.get(`${employeeId}|${istDateKey(r.date)}`) ?? 0,
                    })),
                    newRules ? { ...empRules, ...switches, excuseAnyHalfDay: excusedOn, fullDayToleranceMinutes: Number.isFinite(toleranceMinutes) ? toleranceMinutes : 15 } : { ...empRules, ...switches },
                );
                if (longShift) applyLong(monthRecs, result);
                for (const r of monthRecs) {
                    const want = result.get(istDateKey(r.date));
                    if (!want) continue;
                    if (r.isLate === want.isLate && r.isShortHours === want.isShortHours && r.isRedDay === want.isRedDay && r.penalty === want.penalty) continue;
                    await save(r, employeeId, { isLate: want.isLate, isShortHours: want.isShortHours, isRedDay: want.isRedDay, penalty: want.penalty });
                    changed++;
                }
            }
            continue;
        }

        // Legacy ladder for operators and housekeeping: the first free red days
        // are NONE, then day4 / day5 penalties, then day6+ for the rest of the month.
        const empRow = employees.find((e) => e.EMPNO === employeeId);
        const floorLen = empRow?.employeeClass === "HOUSEKEEPING" ? await classLengthHours("housekeeping", ["08:00", "16:00"]) : await classLengthHours("operator_day", ["08:00", "20:00"]);
        const floorHours = floorLen / 2 + extraMinutes / 60;
        const floorGrace = rules.halfDayGraceMinutes ?? 30;
        const rank = (k: string) => (k === "FULL_DAY" ? 2 : k === "HALF_DAY" ? 1 : 0);
        const longLadder = longOn && empRow?.employeeClass !== "HOUSEKEEPING" && (await classLengthHours("operator_day", ["08:00", "20:00"])) >= longShiftHours;
        const wanted: { r: (typeof recs)[number]; date: string; hoursWorked: number | null; isShortHours: boolean; missingPunchOut: boolean; penalty: string }[] = [];
        let ordinal = 0;
        let month = -1;
        for (const r of recs) {
            const m = r.date.getFullYear() * 12 + r.date.getMonth();
            if (m !== month) { month = m; ordinal = 0; }
            let want: PenaltyKind | string = "NONE";
            if (countsAllRedDays ? (r.isRedDay && ((lateOn && r.isLate) || (shortOn && r.isShortHours) || (!r.isLate && !r.isShortHours))) : lateOn && r.isLate) {
                ordinal++;
                if (ordinal <= freeDays) want = "NONE";
                else if (ordinal === freeDays + 1) want = day4;
                else if (ordinal === freeDays + 2) want = day5;
                else want = day6;
            }
            if (want === "NONE" && missingOut(r) && !holidayKeys.has(istDateKey(r.date)) && !isWeekOff(istDateKey(r.date))) want = "HALF_DAY";
            // Not even half the shift worked (with the grace): the day does not count. Shorter than a half day's time, at best a half day.
            if (shortOn && r.isShortHours && r.hoursWorked !== null && !holidayKeys.has(istDateKey(r.date)) && !isWeekOff(istDateKey(r.date))) {
                const floor: PenaltyKind = floorOn && r.hoursWorked < floorHours - floorGrace / 60 ? "FULL_DAY" : r.hoursWorked < floorHours ? "HALF_DAY" : "NONE";
                if (rank(floor) > rank(want)) want = floor;
            }
            wanted.push({ r, date: istDateKey(r.date), hoursWorked: r.hoursWorked, isShortHours: r.isShortHours, missingPunchOut: missingOut(r), penalty: String(want) });
        }
        if (longLadder) {
            for (const month of new Set(wanted.map((w) => w.date.slice(0, 7))))
                applyLongShiftFullDay(wanted.filter((w) => w.date.startsWith(month) && w.date >= longFrom), longMinHours, longPerMonth);
        }
        for (const w of wanted) {
            if (w.r.penalty !== w.penalty) { await save(w.r, employeeId, { penalty: w.penalty }); changed++; }
        }
    }
    return { changed };
}
