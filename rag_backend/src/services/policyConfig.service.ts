import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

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
    "leave.approval.stages": "MANAGER_THEN_HR",
    "leave.birthday_bonus.days": 1,
    "leave.anniversary_bonus.days": 1,
    "attendance.shift.start_time": "09:30",
    "attendance.shift.end_time": "18:30",
    "attendance.shift.grace_minutes": 15,
    "attendance.shift.min_daily_hours": 9,
    // Office staff (HR, 2026-11-04): arrival up to shift start + grace is on time; up to this
    // cut-off it is a minor late, of which the first `free_minor_days` a month are free and the
    // rest are half days; after the cut-off every late is a half day.
    "attendance.late.cutoff_time": "10:00",
    "attendance.late.free_minor_days": 3,
    // A worked day of at least this many hours is a full day. A shorter day is a half day,
    // except `monthly_allowance` such day(s) a month are forgiven.
    "attendance.short_day.min_full_hours": 6,
    "attendance.short_day.monthly_allowance": 1,
    // The office rules above apply from this India date (2026 onward). Earlier months keep their stored values.
    "attendance.rules.effective_from": "2026-01-01",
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
};

// Bookkeeping keys the system writes for itself; never shown on the Policy Configuration screen.
const INTERNAL_KEYS = new Set(["holiday.auto_seeded_years"]);

export class PolicyConfigService {
    // organizationId defaults to DEFAULT_ORG_ID everywhere so the 30+ existing
    // call sites (leave/attendance/payroll jobs) keep working unchanged; pass
    // it explicitly from any new per-tenant surface (Company Settings UI).
    static async get<T = unknown>(key: string, organizationId: string = DEFAULT_ORG_ID): Promise<T> {
        const row = await prisma.policyConfig.findUnique({ where: { organizationId_key: { organizationId, key } } });
        if (row) return row.value as T;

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
        return defaultValue as T;
    }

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
        await AuditService.logAction({
            userId: actor.userId,
            action: "Updated Policy Config",
            moduleName: "HRMS.PolicyConfig",
            recordId: key,
            previousValue: existing?.value ?? null,
            newValue: value,
        });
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
