/**
 * Trainees (interns, apprentices, anyone titled trainee) and, if switched on, contract employees on the company
 * payroll pay no PF, PT or ESI at first. PF starts after a set number of months from joining, PT and ESI after
 * their own set number. Two lists in Policy Configuration override the rule for named people.
 */
export interface ExemptionRules {
    traineeOn: boolean; traineePfMonths: number; traineePtEsiMonths: number;
    contractOn: boolean; contractPfMonths: number; contractPtEsiMonths: number;
    /** People who pay nothing, whatever the rule says. */
    exemptPeople: string[];
    /** People whose PF always applies. */
    pfPeople: string[];
}
export interface StatutoryOff { pf: boolean; pt: boolean; esi: boolean }

export const list = (v: unknown): string[] => String(v ?? "").split(/[,\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);

/** Whole months from joining to the first day of the pay month. */
export function monthsSince(joined: Date | null | undefined, month: number, year: number): number {
    if (!joined) return 0;
    const j = new Date(joined.getTime() + 5.5 * 3600_000);
    // Completed months at the start of the pay month: joining on the 1st completes a month on the next 1st.
    const whole = (year - j.getUTCFullYear()) * 12 + (month - 1 - j.getUTCMonth());
    return Math.max(0, j.getUTCDate() > 1 ? whole - 1 : whole);
}

export function statutoryOff(
    emp: { EMPNO: string; employmentType?: string | null; designation?: string | null; dateOfJoining?: Date | null },
    month: number, year: number, r: ExemptionRules,
): StatutoryOff {
    const none: StatutoryOff = { pf: false, pt: false, esi: false };
    const id = emp.EMPNO.toUpperCase();
    if (r.exemptPeople.includes(id)) return { pf: !r.pfPeople.includes(id), pt: true, esi: true };
    const trainee = emp.employmentType === "INTERN" || emp.employmentType === "APPRENTICE" || /trainee/i.test(emp.designation ?? "");
    const contract = emp.employmentType === "CONTRACT";
    let pfAfter: number, ptEsiAfter: number;
    if (trainee && r.traineeOn) { pfAfter = r.traineePfMonths; ptEsiAfter = r.traineePtEsiMonths; }
    else if (contract && r.contractOn) { pfAfter = r.contractPfMonths; ptEsiAfter = r.contractPtEsiMonths; }
    else return none;
    const served = monthsSince(emp.dateOfJoining, month, year);
    return { pf: served < pfAfter && !r.pfPeople.includes(id), pt: served < ptEsiAfter, esi: served < ptEsiAfter };
}
