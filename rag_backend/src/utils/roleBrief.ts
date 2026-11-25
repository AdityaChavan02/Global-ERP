/** The role details a candidate is told before the application form. */
export const WORK_MODES = ["ONSITE", "HYBRID", "OFFSITE"] as const;
export const WORK_MODE_LABEL: Record<string, string> = { ONSITE: "On site", HYBRID: "Hybrid", OFFSITE: "Off site" };
export const BRIEF_KEYS = ["workMode", "workLocation", "workingHours", "ctcMin", "ctcMax", "roleSummary", "responsibilities", "requirements"] as const;

const text = (v: unknown, max = 4000): string | null => { const t = String(v ?? "").trim().slice(0, max); return t || null; };
const money = (v: unknown): number | null => { const n = Math.round(Number(String(v ?? "").replace(/[^\d.]/g, ""))); return Number.isFinite(n) && n > 0 && n < 1e9 ? n : null; };

export function normaliseBrief(b: Record<string, unknown>) {
    const mode = String(b.workMode ?? "").toUpperCase();
    let ctcMin = money(b.ctcMin);
    let ctcMax = money(b.ctcMax);
    if (ctcMin && ctcMax && ctcMin > ctcMax) [ctcMin, ctcMax] = [ctcMax, ctcMin];
    return {
        workMode: (WORK_MODES as readonly string[]).includes(mode) ? mode : null,
        workLocation: text(b.workLocation, 200),
        workingHours: text(b.workingHours, 200),
        ctcMin,
        ctcMax: ctcMax ?? ctcMin,
        roleSummary: text(b.roleSummary),
        responsibilities: text(b.responsibilities),
        requirements: text(b.requirements),
    };
}

/** Only the brief fields that were actually sent, for partial updates. */
export function pickBrief(b: Record<string, unknown>) {
    const all = normaliseBrief(b);
    const out: Record<string, unknown> = {};
    for (const k of BRIEF_KEYS) if (k in b) out[k] = (all as Record<string, unknown>)[k];
    return out;
}

export const inr = (n: number) => `INR ${n.toLocaleString("en-IN")}`;
export const ctcText = (min?: number | null, max?: number | null) =>
    min && max && min !== max ? `${inr(min)} to ${inr(max)} per year (tentative)` : min || max ? `About ${inr((min ?? max)!)} per year (tentative)` : "To be discussed";
