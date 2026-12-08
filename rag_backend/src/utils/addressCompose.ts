/** Joins the parts of an address into the one line everything else reads: "12 Made Up Road, Pune, Maharashtra - 411001". */
export function composeAddress(p: { line?: unknown; city?: unknown; state?: unknown; pincode?: unknown }): string {
    const t = (v: unknown) => String(v ?? "").trim();
    const tail = [t(p.city), t(p.state)].filter(Boolean).join(", ");
    const head = [t(p.line), tail].filter(Boolean).join(", ");
    return t(p.pincode) ? `${head}${head ? " - " : ""}${t(p.pincode)}` : head;
}

const KINDS = ["present", "permanent"] as const;

/**
 * When any part of an address is sent, rebuild the joined text from the parts (the saved ones fill what was not sent).
 * "Permanent is the same as present" copies the present parts across. Mutates `body`.
 */
export function applyAddressParts(body: Record<string, any>, existing: Record<string, any> | null): void {
    const same = "permanentSameAsPresent" in body ? body.permanentSameAsPresent === true : !!existing?.permanentSameAsPresent;
    if ("permanentSameAsPresent" in body) body.permanentSameAsPresent = same;
    const pick = (kind: string, part: string) => (`${kind}${part}` in body ? body[`${kind}${part}`] : existing?.[`${kind}${part}`]);
    if (KINDS.some((k) => ["AddressLine", "City", "State", "Pincode"].some((p) => `${k}${p}` in body)) || "permanentSameAsPresent" in body) {
        for (const k of KINDS) {
            const src = k === "permanent" && same ? "present" : k;
            const parts = { line: pick(src, "AddressLine"), city: pick(src, "City"), state: pick(src, "State"), pincode: pick(src, "Pincode") };
            const touched = ["AddressLine", "City", "State", "Pincode"].some((p) => `${k}${p}` in body || (k === "permanent" && same && `present${p}` in body)) || (k === "permanent" && "permanentSameAsPresent" in body);
            if (!touched) continue;
            body[`${k}AddressLine`] = parts.line ?? null; body[`${k}City`] = parts.city ?? null; body[`${k}State`] = parts.state ?? null; body[`${k}Pincode`] = parts.pincode ?? null;
            const joined = composeAddress(parts);
            body[`${k}Address`] = joined || null;
        }
    }
}
