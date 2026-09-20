/**
 * Nominee share validation (HRMS spec 5.6): "Nominee share percentages
 * across all nominees for an employee must sum to exactly 100% - validate
 * server-side before allowing save." Applies to the EPF Nomination &
 * Declaration form (Form 2)'s epfNominees rows - see
 * Frontend/src/app/components/NominationandDeclarationForm.tsx, column
 * "Total amount of share of accumulation in provident fund to be paid to
 * each nominee".
 */

const TOLERANCE = 0.01;

export interface NomineeShareValidationResult {
    valid: boolean;
    sum: number;
    message?: string;
}

export function validateNomineeSharesSum100(epfNominees: unknown): NomineeShareValidationResult {
    const rows = (Array.isArray(epfNominees) ? epfNominees : []).filter((n: any) => {
        return !!(n?.nameAddress?.trim() || n?.relationship?.trim() || n?.shareAmount?.toString().trim() || n?.dob?.trim());
    });

    if (rows.length === 0) {
        // No nominees entered yet - enforcing "must sum to 100" on an empty
        // form belongs to a separate required-field check at final
        // submission, not this validator.
        return { valid: true, sum: 0 };
    }

    let sum = 0;
    for (const row of rows as any[]) {
        const raw = String(row.shareAmount ?? "").trim().replace(/%/g, "");
        const n = Number(raw);
        if (raw === "" || !Number.isFinite(n)) {
            return {
                valid: false,
                sum: NaN,
                message: `Nominee "${row.nameAddress || "unnamed"}" has an invalid share value: "${row.shareAmount ?? ""}".`,
            };
        }
        sum += n;
    }

    if (Math.abs(sum - 100) > TOLERANCE) {
        return {
            valid: false,
            sum,
            message: `Nominee shares must sum to exactly 100%. Current total: ${sum}%.`,
        };
    }

    return { valid: true, sum };
}
