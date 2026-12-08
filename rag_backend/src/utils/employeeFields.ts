/**
 * What each Employee Master field may hold. Names take letters only, numbers take digits only, and so on. The same
 * rules run in the forms (as you type) and here, so nothing odd can be saved from anywhere else either.
 */
export type Kind = "name" | "phone10" | "phoneAny" | "digits12" | "pan" | "ifsc" | "bankAccount" | "pincode" | "email";

export const FIELD_KINDS: Record<string, Kind> = {
    name: "name", emergencyContactPerson: "name", fatherName: "name", motherName: "name", spouseName: "name",
    presentMobile: "phone10", permanentMobile: "phone10", emergencyMobile: "phone10", companyMobile: "phone10",
    presentTelephone: "phoneAny", permanentTelephone: "phoneAny",
    aadhaar: "digits12", uanNumber: "digits12", panNo: "pan", bankIfscCode: "ifsc", bankAccountNumber: "bankAccount",
    presentPincode: "pincode", permanentPincode: "pincode",
    presentEmail: "email", permanentEmail: "email",
};

const LABEL: Record<string, string> = {
    name: "Name", emergencyContactPerson: "Emergency contact name", fatherName: "Father's name", motherName: "Mother's name", spouseName: "Spouse's name",
    presentMobile: "Personal mobile", permanentMobile: "Permanent mobile", emergencyMobile: "Emergency contact mobile", companyMobile: "Company mobile",
    presentTelephone: "Telephone", permanentTelephone: "Permanent telephone", aadhaar: "Aadhaar", uanNumber: "UAN", panNo: "PAN", bankIfscCode: "IFSC",
    bankAccountNumber: "Bank account", presentPincode: "Pin code", permanentPincode: "Permanent pin code", presentEmail: "Email", permanentEmail: "Permanent email",
};

const RULES: Record<Kind, { ok: (v: string) => boolean; say: string }> = {
    name: { ok: (v) => /^[\p{L}][\p{L} .'’-]*$/u.test(v), say: "must be a name: letters only, no numbers." },
    phone10: { ok: (v) => /^[0-9]{10}$/.test(v), say: "must be a 10-digit number." },
    phoneAny: { ok: (v) => /^[0-9]{6,13}$/.test(v), say: "must be a number (digits only)." },
    digits12: { ok: (v) => /^[0-9]{12}$/.test(v), say: "must be 12 digits." },
    pan: { ok: (v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), say: "must look like ABCDE1234F." },
    ifsc: { ok: (v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), say: "must look like HDFC0001234." },
    bankAccount: { ok: (v) => /^[0-9]{6,20}$/.test(v), say: "must be digits only (6 to 20)." },
    pincode: { ok: (v) => /^[0-9]{6}$/.test(v), say: "must be 6 digits." },
    email: { ok: (v) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v), say: "does not look right." },
};

/** Tidies the typed value for its kind (digits only for numbers, capitals for PAN and IFSC). */
export function tidy(kind: Kind, v: string): string {
    const t = v.trim();
    switch (kind) {
        case "phone10": { const d = t.replace(/[^0-9]/g, ""); return d.length > 10 ? d.slice(-10) : d; }
        case "phoneAny": case "digits12": case "bankAccount": case "pincode": return t.replace(/[^0-9]/g, "");
        case "pan": case "ifsc": return t.replace(/\s+/g, "").toUpperCase();
        case "email": return t.toLowerCase();
        default: return t.replace(/\s+/g, " ");
    }
}

/**
 * Checks (and tidies, in place) the typed fields of a save. Only fields that are being changed are judged, so an old
 * record with an odd value never blocks an unrelated edit. Returns the first problem in plain words, or null.
 */
export function checkFields(body: Record<string, unknown>, existing: Record<string, unknown> | null): string | null {
    for (const [field, kind] of Object.entries(FIELD_KINDS)) {
        if (!(field in body)) continue;
        const raw = body[field];
        if (raw == null || raw === "") continue;
        // The Aadhaar and PAN the form echoes back masked are ignored by the caller.
        if (typeof raw === "string" && /^X+/i.test(raw) && (field === "aadhaar" || field === "panNo")) continue;
        const v = tidy(kind, String(raw));
        if (existing && String(existing[field] ?? "") === String(raw)) { continue; }
        if (!RULES[kind].ok(v)) return `${LABEL[field] ?? field} ${RULES[kind].say}`;
        body[field] = v;
    }
    return null;
}
