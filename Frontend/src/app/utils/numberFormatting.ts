export function formatIntegerWithTwoDecimals(value: unknown): string {
    if (value === null || value === undefined) return "";

    const text = String(value);
    if (!text.trim()) return text;

    const match = text.match(/^(\s*(?:(?:[A-Z]{3}|[$€£₹])\s*)?)([-+]?\d[\d,]*)(\s*(?:[A-Za-z%/().-].*)?)$/);
    if (!match) return text;

    const [, prefix, numericPart, suffix] = match;
    return `${prefix}${numericPart}.00${suffix}`;
}

export function shouldFormatFinancialOrWeightLabel(label: string): boolean {
    const normalized = label.toLowerCase();
    if (normalized.includes("validity") || normalized.includes("reference")) return false;
    return /\b(weight|rate|amount|cost)\b/.test(normalized);
}

export function formatFinancialOrWeightValue(label: string, value: unknown): string {
    const text = value === null || value === undefined ? "" : String(value);
    return shouldFormatFinancialOrWeightLabel(label)
        ? formatIntegerWithTwoDecimals(text)
        : text;
}
