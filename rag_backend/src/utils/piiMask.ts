/**
 * PII masking helpers (HRMS spec 3.3). Aadhaar/PAN are masked in every
 * response by default; unmasking goes through a dedicated, audited,
 * rate-limited "reveal" action (see revealEmployeePiiField in
 * employeeController.ts) rather than ever being included in a normal GET.
 */

export function maskAadhaar(value: string | null | undefined): string | null {
    if (!value) return null;
    const digits = value.replace(/\D/g, "");
    if (digits.length < 4) return "XXXX XXXX XXXX";
    const last4 = digits.slice(-4);
    return `XXXX XXXX ${last4}`;
}

export function maskPan(value: string | null | undefined): string | null {
    if (!value) return null;
    if (value.length < 4) return "X".repeat(value.length);
    const last4 = value.slice(-4);
    return `${"X".repeat(Math.max(0, value.length - 4))}${last4}`;
}

export function maskBankAccount(value: string | null | undefined): string | null {
    if (!value) return null;
    const digits = value.replace(/\D/g, "");
    if (digits.length < 4) return "XXXX";
    return `XXXX${digits.slice(-4)}`;
}

/** Returns a shallow-copied employee-shaped object with aadhaar/panNo masked. */
export function maskEmployeePii<T extends { aadhaar?: string | null; panNo?: string | null }>(
    employee: T,
    opts: { showPan?: boolean; showAadhaar?: boolean } = {}
): T {
    return {
        ...employee,
        // Whoever edits the Employee Master sees the Aadhaar number in full (owner's decision); everyone else gets it masked.
        aadhaar: opts.showAadhaar ? employee.aadhaar : maskAadhaar(employee.aadhaar),
        // HR sees the full PAN (decision 2026-11-14); everyone else gets it masked.
        panNo: opts.showPan ? employee.panNo : maskPan(employee.panNo),
    };
}
