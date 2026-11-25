import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * Letter numbers like ECP/HR/OFFER/2026-27/001. One series per kind of letter, restarting each financial
 * year (April to March). The counter is bumped in one database statement, so two letters issued at the same
 * moment can never get the same number, and every number is kept in the letter register.
 */

export const LETTER_SERIES = {
    OFFER: "OFFER",
    APPOINTMENT: "APPT",
    INTERNSHIP: "INTERN",
    REVISION: "REVISION",
    PROMOTION: "PROMOTION",
    RELIEVING: "RELIEVING",
    TERMINATION: "TERMINATION",
    REQUISITION: "REQ",
    CERTIFICATE: "CERT",
    IDCARD: "IDCARD",
} as const;
export type LetterSeries = (typeof LETTER_SERIES)[keyof typeof LETTER_SERIES];

/** "2026-27" for any date from April 2026 to March 2027 (India date). */
export function financialYearLabel(d: Date = new Date()): string {
    const ist = new Date(d.getTime() + 5.5 * 3600000);
    const y = ist.getUTCFullYear();
    const start = ist.getUTCMonth() + 1 >= 4 ? y : y - 1;
    return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export function formatLetterNo(series: string, fy: string, seq: number): string {
    return `ECP/HR/${series}/${fy}/${String(seq).padStart(3, "0")}`;
}

/** Takes the next number in a series. */
export async function nextLetterNo(series: LetterSeries, when: Date = new Date()): Promise<{ letterNo: string; seq: number; fy: string }> {
    const fy = financialYearLabel(when);
    const rows = await prisma.$queryRaw<{ last_seq: number }[]>`
        INSERT INTO hr_letter_counters (organization_id, series, fy, last_seq)
        VALUES (${DEFAULT_ORG_ID}, ${series}, ${fy}, 1)
        ON CONFLICT (organization_id, series, fy) DO UPDATE SET last_seq = hr_letter_counters.last_seq + 1
        RETURNING last_seq`;
    const seq = Number(rows[0].last_seq);
    return { letterNo: formatLetterNo(series, fy, seq), seq, fy };
}

/** Numbers a letter and records it in the register in one step. */
export async function issueLetter(input: {
    series: LetterSeries;
    subjectName?: string | null;
    employeeId?: string | null;
    candidateId?: string | null;
    issuedBy?: string | null;
    details?: Record<string, unknown>;
}) {
    const { letterNo } = await nextLetterNo(input.series);
    const row = await prisma.hrLetter.create({
        data: {
            letterNo, series: input.series, subjectName: input.subjectName ?? null, employeeId: input.employeeId ?? null,
            candidateId: input.candidateId ?? null, issuedBy: input.issuedBy ?? null, details: (input.details ?? {}) as object,
        },
    });
    return row;
}
