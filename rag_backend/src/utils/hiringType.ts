/**
 * Kind of hiring.
 *   INTERN     fixed-duration contract (months), no probation, same product access as a junior
 *   JUNIOR     probation (months), then converted to permanent
 *   MANAGER    permanent, with the usual probation if one is set
 *   PERMANENT  any other permanent role
 */
export const HIRING_TYPES = ["INTERN", "APPRENTICE", "JUNIOR", "MANAGER", "PERMANENT"] as const;
export type HiringType = (typeof HIRING_TYPES)[number];
export const DEFAULT_CONTRACT_MONTHS = 6;
export const DEFAULT_PROBATION_MONTHS = 6;

export const HIRING_LABEL: Record<HiringType, string> = {
    INTERN: "Intern (fixed-duration contract)",
    APPRENTICE: "Apprentice (fixed-duration training)",
    JUNIOR: "Junior (probation, then permanent)",
    MANAGER: "Manager",
    PERMANENT: "Permanent employee",
};

const months = (v: unknown, fallback: number | null): number | null => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 && n <= 60 ? n : fallback;
};

/** Cleans the three hiring fields; interns get a contract length, juniors a probation length, nobody both. */
export function normaliseHiring(input: { hiringType?: unknown; contractMonths?: unknown; probationMonths?: unknown }): {
    hiringType: HiringType | null; contractMonths: number | null; probationMonths: number | null;
} {
    const t = String(input.hiringType ?? "").toUpperCase();
    const hiringType = (HIRING_TYPES as readonly string[]).includes(t) ? (t as HiringType) : null;
    if (hiringType === "INTERN" || hiringType === "APPRENTICE") return { hiringType, contractMonths: months(input.contractMonths, DEFAULT_CONTRACT_MONTHS), probationMonths: null };
    if (hiringType === "JUNIOR") return { hiringType, contractMonths: null, probationMonths: months(input.probationMonths, DEFAULT_PROBATION_MONTHS) };
    if (hiringType) return { hiringType, contractMonths: null, probationMonths: months(input.probationMonths, null) };
    return { hiringType: null, contractMonths: null, probationMonths: null };
}
