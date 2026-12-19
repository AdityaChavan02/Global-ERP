import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import type { DayCell, RegisterTotals } from "../utils/attendanceRegisterCore";

/**
 * Months HR has tallied with their own sheets. For these the sheet is the record: the register, arrears, leave and
 * payslips read it, and the late / short-hours rules no longer re-judge those days. Punch times are never altered.
 */
export interface SheetMonth { days: DayCell["code"][]; ha: number; pr: number; ab: number; lv: number; arrears: number; wo: number; ph: number; td: number }
export type Reconciled = Record<string, Record<string, SheetMonth>>; // "2026-10" -> empNo -> sheet row

export const RECONCILED_KEY = "attendance.reconciled_months";

export async function reconciledMonths(): Promise<Reconciled> {
    const row = await prisma.policyConfig.findFirst({ where: { organizationId: DEFAULT_ORG_ID, key: RECONCILED_KEY }, select: { value: true } });
    return (row?.value as Reconciled | undefined) ?? {};
}

export const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/** The register row as the sheet has it. Arrears earned stays as worked out: the sheet does not record it. */
export function applySheet(cells: DayCell[], totals: RegisterTotals, sheet: SheetMonth): { cells: DayCell[]; totals: RegisterTotals } {
    return {
        cells: cells.map((c, i) => (sheet.days[i] ? { ...c, code: sheet.days[i], halfLeave: false, lateCut: false, unpaidOff: false } : c)),
        totals: { ...totals, ha: sheet.ha, pr: sheet.pr, ab: sheet.ab, lv: sheet.lv, wo: sheet.wo, ph: sheet.ph, td: sheet.td - sheet.arrears, offLoss: 0, unpaid: 0, weeklyOffWorked: 0 },
    };
}
