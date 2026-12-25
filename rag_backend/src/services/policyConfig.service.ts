import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import crypto from "crypto";

/**
 * Central registry of every policy constant the HRMS business rules read
 * from, with a hardcoded fallback default. A default is lazily seeded into
 * hr_policy_config the first time it's read, so the Admin "Policy
 * Configuration" screen always reflects real, editable rows rather than a
 * value baked into application code (HRMS spec, Guiding Principle 4).
 *
 * Values marked "confirmed with HR YYYY-MM-DD" encode an explicit decision
 * from Section 2 of the plan, not a guessed default.
 */
const POLICY_DEFAULTS: Record<string, unknown> = {
    // confirmed with owner 2026-11-03: every employee earns 1 casual leave per
    // month (12 a year), accumulating. Sick and earned leave do not accrue.
    "leave.cl.annual_days": 12,
    // Leave encashment is not used. Off hides it from exit settlements; turn on only if it is ever needed.
    "leave.encashment.enabled": false,
    // Directors and senior management stay out of every HR list and table unless this is turned on.
    "hr.show_directors": false,
    "leave.cl.monthly_accrual": 1,
    // false = unused casual leave carries into the next year (it keeps accumulating)
    "leave.cl.lapse_at_year_end": false,
    "leave.sl.annual_days": 0,
    "leave.sl.monthly_accrual": 0,
    "leave.el.annual_days": 0,
    "leave.el.monthly_accrual": 0,
    "leave.el.carry_forward_cap_days": 45,
    // confirmed with HR 2026-08-20: cap is enforced biennially, not yearly
    "leave.el.cap_enforcement_cycle_years": 2,
    // confirmed with HR 2026-08-20: excess at the cap checkpoint is forfeited, not paid out
    "leave.el.overflow_treatment": "LAPSE",
    // 0 = no separate probation pool: probationers earn the standard 1 CL a month
    "leave.probation.monthly_accrual_days": 0,
    // confirmed with user 2026-09-05: probation is 2 months; unused
    // probation-accrued leave expires the day after probationEndDate
    // (or dateOfJoining + this many months if probationEndDate isn't set)
    "leave.probation.duration_months": 2,
    "leave.planned_leave.monthly_cap_days": 7,
    "leave.planned_leave.min_advance_notice_days": 21,
    "leave.pms.monthly_days": 1,
    "leave.pms.carry_forward": false,
    "leave.maternity.paid_months": 6,
    "leave.paternity.paid_working_days": 5,
    "leave.miscarriage.paid_weeks": 6,
    "leave.comp_off.validity_months": 3,
    "leave.comp_off.counts_against_planned_cap": false,
    // confirmed with HR 2026-08-20: always Manager then HR, both required
    "leave.approval.stages": "DEPARTMENT_HEAD",
    "leave.birthday_bonus.days": 1,
    "leave.anniversary_bonus.days": 1,
    "attendance.shift.start_time": "09:30",
    "attendance.shift.end_time": "18:00",
    "attendance.shift.grace_minutes": 15,
    "attendance.shift.min_daily_hours": 8.25,
    // Office staff (HR, 2026-11-04): arrival up to shift start + grace is on time; up to this
    // cut-off it is a minor late, of which the first `free_minor_days` a month are free and the
    // rest are half days; after the cut-off every late is a half day.
    "attendance.late.cutoff_time": "10:00",
    "attendance.late.free_minor_days": 3,
    // HR 2026-11-25: the free lates count every late arrival (after 09:45), including those after the cut-off. Off: after the
    // cut-off every late is a half day and does not use up a free late.
    "attendance.late.free_days_apply_after_cutoff": true,
    // Phone punch: off until the administrator confirms the legal checklist (compliance register R3).
    // Gratuity: who joins the list, and the amount formula (last drawn gross x rounded years x days per year / (30 - weekly offs)).
    "gratuity.company_min_years": 5,
    "gratuity.contractor_min_years": 1,
    "gratuity.days_per_year": 15,
    "gratuity.retirement_age": 58,
    "gratuity.weekly_offs_per_month": 4,
    // Employee numbers shown as on gratuity so the claim forms can be tried out. Their records are not changed.
    "gratuity.test_empnos": "",
    // Late-stay waiver: only after this many minutes past the shift end, and the next-day grace is this share of the time stayed.
    "attendance.late_stay.min_minutes": 60,
    "attendance.late_stay.grace_percent": 50,
    // Phone punch: at the company premises (a saved work site) the punch-out is on the office device only. Away from it, phone punch with the face is the only way, and the day cannot be corrected afterwards.
    "attendance.phone_punch.premises_device_only.enabled": true,
    "attendance.phone_punch.enabled": false,
    "attendance.phone_punch.consent_choice": false,
    "attendance.phone_punch.legal_checklist_done": false,
    "attendance.phone_punch.face_threshold": 0.45,
    "attendance.phone_punch.max_accuracy_m": 100,
    // Short leave: on a short day, leaving at or after this time (and not arriving after the late cut-off) counts as a full day,
    // `attendance.short_day.monthly_allowance` times a month.
    "attendance.short_leave.cutoff_time": "15:00",
    // The least time worked that is a full day is set per shift class under attendance.class.*.full_day_min_time.
    // A shorter day is a half day, except `monthly_allowance` such day(s) a month are forgiven.
    "attendance.short_day.monthly_allowance": 1,
    // A day counts as at least a half day only when this long is worked: half the shift plus this many minutes.
    // Short of that by no more than the grace below is still a half day; short by more is an absent day.
    // Contract workers are counted on hours worked and are not judged by this.
    "attendance.half_day.extra_minutes": 60,
    "attendance.half_day.grace_minutes": 30,
    // This close to a full day still counts as full; and the month's first half day is not cut. Both from this date.
    "attendance.short_day.tolerance_minutes": 15,
    "attendance.half_day.excused_from": "2026-11-01",
    // People on the company payroll who are paid on hours worked like contract workers (comma-separated employee numbers).
    "attendance.hours_based_empnos": "EMP008",
    // The office rules above apply from this India date (2026 onward). Earlier months keep their stored values.
    "attendance.rules.effective_from": "2026-01-01",
    // A day with no way out is a half day from this India date until it is reconciled. Blank: never.
    "attendance.missing_punch_out.half_day_from": "2026-12-01",
    "attendance.late_escalation.free_days_per_month": 3,
    "attendance.late_escalation.day4_penalty": "HALF_DAY",
    "attendance.late_escalation.day5_penalty": "FULL_DAY",
    "attendance.late_escalation.day6_plus_penalty": "HALF_DAY",
    // confirmed with HR 2026-08-20: every red day counts, no late-vs-short-hours split
    "attendance.late_escalation.counts_all_red_days": true,
    // F5 compliance score (confirmed with user 2026-09-05: simple default -
    // 100 minus a per-late-day penalty minus a per-absent-day penalty,
    // clamped to 0-100). Absences weigh more than lateness since missing a
    // day entirely is worse than arriving late; a day covered by an
    // APPROVED leave application is excused, not counted as absent.
    "attendance.compliance.late_penalty_points": 2,
    "attendance.compliance.absent_penalty_points": 5,
    "statutory.esi_wage_ceiling_monthly": 21000,
    // PF: basic above the ceiling pays the fixed cap; at/below pays the rate (12%) of basic.
    // Change the cap here (e.g. 1800 -> 3000) - no code change needed.
    "statutory.pf_wage_ceiling_monthly": 15000,
    "statutory.pf_contribution_cap_monthly": 1800,
    // Overtime is paid per hour at one day's gross / days in month / this many hours.
    "payroll.overtime_hours_per_day_divisor": 8,
    // Diwali bonus: 8.33% of the salary for the months worked, at most 12 months, counted up to the
    // last day of the month before Diwali; office staff on the company payroll only. Payable from
    // the 10th to the 15th of the Diwali month. Not shown on payslips.
    "bonus.diwali_percent": 0.0833,
    "bonus.max_months": 12,
    "bonus.pay_from_day": 10,
    "bonus.pay_to_day": 15,
    // Diwali holiday length; its dates are worked out every year automatically.
    "holiday.diwali_days": 4,
    // Years for which the fixed holidays and Diwali were already added to the calendar.
    "holiday.auto_seeded_years": [],
    // CTC breakup formula (HRMS spec 5.3) - ported from the existing
    // frontend ctcCalculator.ts so the new backend Salary Structure agrees
    // with the figures HR already sees in Pay Slip Generation, rather than
    // introducing a second, different formula.
    "ctc.basic_da_percent_of_ctc": 0.5,
    "ctc.hra_percent_of_basic_da": 0.5,
    "ctc.conveyance_annual": 19200,
    "ctc.medical_annual": 15000,
    "ctc.pt_annual": 2400,
    "ctc.pf_employee_percent_of_basic_da": 0.12,
    "ctc.pf_employer_percent_of_basic_da": 0.12,
    "ctc.gratuity_percent_of_basic_da": 0.0481,
    "ctc.esi_employee_percent_of_gross": 0.0075,
    "ctc.esi_employer_percent_of_gross": 0.0325,
    "statutory.missing_data_grace_period_days": 15,
    "notice_period.manager.probation_months": 1,
    "notice_period.manager.confirmed_months": 3,
    "notice_period.employee.probation_months": 1,
    "notice_period.employee.confirmed_months": 2,
    // confirmed with HR 2026-08-20: applies to interns/contractors too
    "notice_period.applies_to_interns_contractors": true,
    "notification.birthday.lead_days": [3, 1],
    "notification.anniversary.lead_days": [3, 1],
    "notification.probation_deadline.lead_days": [14, 7, 1],
    "notification.comp_off_expiry.lead_days": [7],
    "notification.leave_approval_escalation.hours": 48,
    "grievance.sla_days": 5,

    // ── Switches and values added so HR can change how the rules behave ──────────────
    // Pay
    "payroll.pf.enabled": true,
    "statutory.esi.enabled": true,
    "payroll.pt.enabled": true,
    "payroll.pt.monthly_amount": 200,
    "payroll.pt.february_amount": 300,
    "payroll.overtime.enabled": true,
    "payroll.double_shift.regular_hours": 8,
    // Overtime on a day counts only when it is more than this many minutes (then all of it counts). Staff and contractors.
    "payroll.overtime.minimum_minutes": 30,
    // "EMP015:4" = on that weekday (1 Monday .. 7 Sunday) every hour that person works is overtime, not a normal day.
    "payroll.overtime.full_days": "",
    "payroll.arrears.enabled": true,
    // Advance and EMI: the Advance tab in profiles, bank EMIs taken from salary, and the "what's new" notice. Off until the admin switches it on.
    "feature.advance_emi.enabled": false,
    // DSI (Daily Small Improvements): everyone posts before and after pictures of small improvements; everyone is told. On by default.
    "feature.dsi.enabled": true,
    // Trainees (interns, apprentices) pay no PF, PT or ESI at first: PF starts after this many months from joining, PT and ESI after theirs.
    "statutory.trainee.exempt.enabled": true,
    "statutory.trainee.pf_after_months": 12,
    "statutory.trainee.pt_esi_after_months": 12,
    // The same for contract employees on the company payroll. Off keeps them paying from the first month.
    "statutory.contract.exempt.enabled": false,
    "statutory.contract.pf_after_months": 12,
    "statutory.contract.pt_esi_after_months": 12,
    // Employee numbers (comma separated). Listed people pay no PF, PT or ESI; the second list keeps PF on for named people.
    "statutory.exempt.people": "",
    "statutory.pf.always_people": "",
    // People whose weekly-off work is not kept as arrear days (their hours are paid as overtime instead).
    "payroll.arrears.excluded_people": "EMP015",
    "payroll.leave_adjustment.enabled": true,
    // Attendance rules
    "attendance.sandwich_rule.enabled": true,
    // Active contract workers are paid the Diwali days with at least this share of the Diwali month attended (0.5 = 50%).
    "attendance.contractor.diwali_min_attendance_percent": 0.5,
    "attendance.half_day_leave_late_cut.enabled": true,
    "attendance.half_day_leave_late_cut.first_half_cutoff": "13:30",
    "attendance.half_day_leave_late_cut.second_half_cutoff": "10:00",
    "attendance.missing_punch_in.counts_as_late": true,
    "attendance.phone_punch.managers_out.enabled": true,
    "payroll.payslips.visible_from": "2026-12",
    "attendance.late.penalty.enabled": true,
    "attendance.short_day.penalty.enabled": true,
    "attendance.half_day.absent_floor.enabled": true,
    "attendance.half_day.excused.enabled": true,
    "attendance.missing_punch_out.half_day.enabled": true,
    "attendance.weekly_off.no_late.enabled": true,
    "attendance.weekly_off.arrear_request.enabled": true,
    "attendance.contractor.diwali_rule.enabled": true,
    "attendance.long_shift_full_day.enabled": true,
    "attendance.long_shift_full_day.shift_hours": 12,
    "attendance.long_shift_full_day.min_hours": 8,
    "attendance.long_shift_full_day.per_month": 1,
    "attendance.long_shift_full_day.from": "2026-09-01",
    "attendance.birthday_paid_leave.enabled": true,
    // Shift times by class (24-hour HH:MM)
    "attendance.class.office.start_time": "09:30",
    "attendance.class.office.end_time": "18:00",
    "attendance.class.housekeeping.start_time": "08:00",
    "attendance.class.housekeeping.end_time": "16:00",
    "attendance.class.operator_day.start_time": "08:00",
    "attendance.class.operator_day.end_time": "20:00",
    "attendance.class.operator_night.start_time": "20:00",
    "attendance.class.operator_night.end_time": "08:00",
    "attendance.class.contractor.start_time": "08:00",
    "attendance.class.contractor.end_time": "20:00",
    // The least time worked (hours:minutes) that counts as a full day, per class. Less is a half day.
    "attendance.class.office.full_day_min_time": "06:00",
    "attendance.class.housekeeping.full_day_min_time": "08:00",
    "attendance.class.operator_day.full_day_min_time": "08:30",
    "attendance.class.operator_night.full_day_min_time": "11:30",
    "attendance.class.contractor.full_day_min_time": "08:00",
    // Custom shifts (set per person): a full day is the shift length less this many minutes (12 h shift, 30 -> 11:30).
    "attendance.class.custom.full_day_shortfall_minutes": 30,
    // Biometric device: how the terminal's scans are read into shifts.
    "biometric.read_punch_state": true,
    // Only punches the terminal sends itself are taken; the old office-PC program is turned away.
    "biometric.terminal_only": true,
    // The In / Out key decides from this date; a doubtful day goes to the department head.
    "biometric.follow_key_from": "2026-12-11",
    "biometric.duplicate_scan_seconds": 180,
    "biometric.min_shift_hours": 4,
    "biometric.max_shift_hours": 16,
    // Leave types on or off
    "leave.cl.enabled": true,
    "leave.sl.enabled": true,
    "leave.el.enabled": true,
    "leave.comp_off.enabled": true,
    "leave.pms.enabled": true,
    "leave.maternity.enabled": true,
    "leave.paternity.enabled": true,
    "leave.miscarriage.enabled": true,
    "leave.birthday_bonus.enabled": true,
    "leave.anniversary_bonus.enabled": true,
    // Reminders and emails
    "notification.birthday.enabled": true,
    "notification.birthday.notify_everyone": true,
    "notification.anniversary.enabled": true,
    "mail.enabled": true,
    "mail.payslips.enabled": true,
    "mail.recruitment.enabled": true,
    // Off: HR adds every holiday by hand. On: the fixed national holidays and Diwali are added automatically each year.
    "holiday.auto_add.enabled": false,
    // Payroll runs for these departments only (comma separated; blank = everyone). Payslips are emailed for these only.
    "payroll.scope_departments": "",
    // Payslips are emailed only after the confirmer has confirmed the month. The confirmer is an employee number.
    "payroll.require_confirmation": true,
    "payroll.confirmer_empno": "EMP006",
    // The person who configures who sees and does what (Access & Roles). Always holds that module.
    "access.configurer_empno": "EMP006",
};

// Bookkeeping keys the system writes for itself; never shown on the Policy Configuration screen.
const INTERNAL_KEYS = new Set([
    "holiday.auto_seeded_years",
    "attendance.reconciled_months",
    "attendance.phone_punch.enabled", "attendance.phone_punch.legal_checklist_done", "attendance.phone_punch.face_threshold", "attendance.phone_punch.max_accuracy_m",
    // Not shown until the rule behind them is built: a setting on the screen must take effect the moment it is saved.
    "leave.anniversary_bonus.days", "leave.anniversary_bonus.enabled", "leave.birthday_bonus.days", "leave.birthday_bonus.enabled",
    "leave.cl.annual_days", "leave.sl.annual_days", "leave.el.annual_days", "leave.el.cap_enforcement_cycle_years",
    "leave.comp_off.counts_against_planned_cap", "leave.maternity.paid_months", "leave.miscarriage.paid_weeks", "leave.paternity.paid_working_days",
    "notice_period.applies_to_interns_contractors", "notice_period.employee.confirmed_months", "notice_period.employee.probation_months",
    "notice_period.manager.confirmed_months", "notice_period.manager.probation_months",
    "notification.leave_approval_escalation.hours", "notification.probation_deadline.lead_days",
]);

const CACHE = new Map<string, { at: number; value: unknown }>();
const CACHE_TTL_MS = 20_000;

/** Checks a new value against the kind of value the setting already holds. Returns an error message or null. */
export function validatePolicyValue(key: string, value: unknown): string | null {
    if (!(key in POLICY_DEFAULTS)) return `Unknown setting: ${key}`;
    const def = POLICY_DEFAULTS[key];
    if (typeof def === "boolean") return typeof value === "boolean" ? null : "This need to be on or off.";
    if (typeof def === "number") {
        if (typeof value !== "number" || !Number.isFinite(value)) return "This must be a number.";
        if (value < 0) return "This can't yet be negative.";
        if (key.includes("percent") && value > 1) return "Enter this as a fraction, for example 0.12 for 12%.";
        if (/\.(pay_from_day|pay_to_day)$/.test(key) && (value < 1 || value > 31)) return "Enter a day between 1 and 31.";
        if (/minutes$/.test(key) && value > 600) return "That is more than 10 hours.";
        if (key === "biometric.duplicate_scan_seconds" && (value < 5 || value > 3600)) return "Enter between 5 and 3600 seconds.";
        if (/^biometric\..*_hours$/.test(key) && (value <= 0 || value > 24)) return "Enter hours between 1 and 24.";
        if (/hours_per_day_divisor$|regular_hours$/.test(key) && (value <= 0 || value > 24)) return "Enter hours between 1 and 24.";
        if (/monthly_amount$|february_amount$/.test(key) && value > 10000) return "That amount looks too high.";
        return null;
    }
    if (Array.isArray(def)) {
        if (!Array.isArray(value)) return "This need to be a list of numbers separated by commas.";
        return value.every((v) => typeof v === "number" && v >= 0) ? null : "Use whole numbers separated by commas.";
    }
    if (typeof def === "string") {
        if (typeof value !== "string") return "This need to be text.";
        if (/(_time|cutoff)$/.test(key) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return key.endsWith("full_day_min_time") ? "Use hours and minutes like 11:30." : "Use 24-hour time like 09:30.";
        if (key.endsWith("effective_from") && Number.isNaN(Date.parse(value))) return "Use a date like 2026-01-01.";
        return null;
    }
    return null;
}

export class PolicyConfigService {
    // organizationId defaults to DEFAULT_ORG_ID everywhere so the 30+ existing
    // call sites (leave/attendance/payroll jobs) keep working unchanged; pass
    // it explicitly from any new per-tenant surface (Company Settings UI).
    static async get<T = unknown>(key: string, organizationId: string = DEFAULT_ORG_ID): Promise<T> {
        const cacheKey = `${organizationId}|${key}`;
        const hit = CACHE.get(cacheKey);
        if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as T;
        const row = await prisma.policyConfig.findUnique({ where: { organizationId_key: { organizationId, key } } });
        if (row) { CACHE.set(cacheKey, { at: Date.now(), value: row.value }); return row.value as T; }

        if (!(key in POLICY_DEFAULTS)) {
            throw new Error(`Unknown policy key: ${key}`);
        }
        const defaultValue = POLICY_DEFAULTS[key];
        try {
            await prisma.policyConfig.create({ data: { key, value: defaultValue as any, organizationId } });
        } catch (error: any) {
            // Race: another request seeded it first - fine, just re-read.
            if (error?.code !== "P2002") throw error;
        }
        CACHE.set(cacheKey, { at: Date.now(), value: defaultValue });
        return defaultValue as T;
    }

    static clearCache() { CACHE.clear(); }

    static async getMany(keys: string[], organizationId: string = DEFAULT_ORG_ID): Promise<Record<string, unknown>> {
        const entries = await Promise.all(keys.map(async (k) => [k, await this.get(k, organizationId)] as const));
        return Object.fromEntries(entries);
    }

    static async set(
        key: string,
        value: unknown,
        actor: { userId?: number; actorLabel?: string },
        organizationId: string = DEFAULT_ORG_ID
    ): Promise<void> {
        if (!(key in POLICY_DEFAULTS)) {
            throw new Error(`Unknown policy key: ${key}`);
        }
        const existing = await prisma.policyConfig.findUnique({ where: { organizationId_key: { organizationId, key } } });
        await prisma.policyConfig.upsert({
            where: { organizationId_key: { organizationId, key } },
            create: { key, value: value as any, updatedBy: actor.actorLabel, organizationId },
            update: { value: value as any, updatedBy: actor.actorLabel },
        });
        CACHE.delete(`${organizationId}|${key}`);
        await prisma.policyChangeLog.create({
            data: { batchId: crypto.randomUUID(), key, previousValue: (existing?.value ?? null) as any, newValue: value as any, changedByName: actor.actorLabel ?? null, organizationId },
        });
    }

    /**
     * Saves several settings at once (the single Save on the Policy Configuration screen). Everything is checked
     * first; if any value is invalid nothing is saved. The change is written to a log that only senior management
     * can read, and senior management is notified. HR and everyone else never see it.
     */
    static async setMany(
        changes: { key: string; value: unknown; label?: string }[],
        actor: { userId?: number; actorLabel?: string; empno?: string | null },
        organizationId: string = DEFAULT_ORG_ID,
        applies?: { effective: import("./policyChangeEffects.service").Effective; includeConfirmed: boolean },
    ): Promise<{ saved: number; errors: Record<string, string>; effects?: { months: { month: number; year: number }[]; skipped: { month: number; year: number }[] } }> {
        const errors: Record<string, string> = {};
        for (const c of changes) {
            const err = validatePolicyValue(c.key, c.value);
            if (err) errors[c.key] = err;
        }
        if (Object.keys(errors).length > 0) return { saved: 0, errors };

        const existing = await prisma.policyConfig.findMany({ where: { organizationId, key: { in: changes.map((c) => c.key) } } });
        const before = new Map(existing.map((r) => [r.key, r.value]));
        const was = (key: string) => (before.has(key) ? before.get(key) : POLICY_DEFAULTS[key]);
        const real = changes.filter((c) => JSON.stringify(was(c.key)) !== JSON.stringify(c.value));
        if (real.length === 0) return { saved: 0, errors };
        const batchId = crypto.randomUUID();
        await prisma.$transaction([
            ...real.map((c) => prisma.policyConfig.upsert({
                where: { organizationId_key: { organizationId, key: c.key } },
                create: { key: c.key, value: c.value as any, updatedBy: actor.actorLabel, organizationId },
                update: { value: c.value as any, updatedBy: actor.actorLabel },
            })),
            ...real.map((c) => prisma.policyChangeLog.create({
                data: {
                    batchId, key: c.key, label: c.label ?? c.key,
                    previousValue: was(c.key) as any,
                    newValue: c.value as any,
                    changedByName: actor.actorLabel ?? null, changedByEmpno: actor.empno ?? null, organizationId,
                },
            })),
        ]);
        CACHE.clear();
        // The office shift is kept the same in Company Settings and in both groups of Policy Configuration.
        const { propagateShiftSettings } = await import("./shiftSettings.service");
        if (await propagateShiftSettings(Object.fromEntries(real.map((c) => [c.key, c.value])), organizationId)) CACHE.clear();
        // Recalculate only what these settings touch, from the month the person chose to this one, in the background.
        const fx = await import("./policyChangeEffects.service");
        const keys = real.map((c) => c.key);
        const lastMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1); // no date given (not from the screen): last month on
        const effective = applies?.effective ?? { from: lastMonth, month: lastMonth.getMonth() + 1, year: lastMonth.getFullYear() };
        const plan = fx.classifyPolicyChange(keys).pay ? await fx.planPolicyEffects(effective, !!applies?.includeConfirmed) : undefined;
        const from = plan && applies ? ` Applies from ${effective.from.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}.` : "";
        void notifySeniorOfPolicyChange(batchId, real.length, actor.actorLabel ?? "HR", real.map((c) => (c as { label?: string }).label || c.key).slice(0, 6).join(", ") + (real.length > 6 ? " and more" : "") + from);
        if (plan) void fx.applyPolicyChangeEffects(keys, plan, effective).catch((e) => console.error("[policy] follow-up recalculation failed:", e));
        return { saved: real.length, errors, effects: plan };
    }

    static async listAll(organizationId: string = DEFAULT_ORG_ID) {
        const existingKeys = new Set(
            (await prisma.policyConfig.findMany({ where: { organizationId }, select: { key: true } })).map((r) => r.key)
        );
        const missing = Object.keys(POLICY_DEFAULTS).filter((k) => !existingKeys.has(k));
        if (missing.length > 0) {
            await prisma.policyConfig.createMany({
                data: missing.map((key) => ({ key, value: POLICY_DEFAULTS[key] as any, organizationId })),
                skipDuplicates: true,
            });
        }
        const rows = await prisma.policyConfig.findMany({ where: { organizationId }, orderBy: { key: "asc" } });
        return rows.filter((r) => !INTERNAL_KEYS.has(r.key));
    }
}

/** Senior management is told at once, and urgently, what was changed and by whom. */
async function notifySeniorOfPolicyChange(batchId: string, count: number, by: string, what: string) {
    try {
        const { alertSeniorManagement } = await import("./rulesOwner");
        await alertSeniorManagement(`${count} policy setting${count === 1 ? "" : "s"} changed`, `${by} changed: ${what}. Open Management Insights to see the old and new values.`, `policy:${batchId}`);
    } catch (e) {
        console.error("[policy] senior notification failed:", e);
    }
}

/** The least overtime on a day that is counted (minutes). */
export async function overtimeMinimumMinutes(): Promise<number> {
    const v = Number(await PolicyConfigService.get<number>("payroll.overtime.minimum_minutes").catch(() => 30));
    return Number.isFinite(v) && v >= 0 ? v : 30;
}
