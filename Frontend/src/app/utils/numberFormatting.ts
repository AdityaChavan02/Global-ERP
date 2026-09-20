export function formatIntegerWithTwoDecimals(value: unknown): string {
    if (value === null || value === undefined) return "";

    const text = String(value).trim();
    if (!text) return "";

    const match = text.match(/^(\s*(?:(?:[A-Z]{3}|[$€£₹])\s*)?)([-+]?\d[\d,]*(?:\.\d+)?)([\s\S]*)$/);
    if (!match) return text;

    const [, prefix, numericPart, suffix] = match;
    const cleanNum = numericPart.replace(/,/g, '');
    const num = parseFloat(cleanNum);
    if (isNaN(num)) return text;

    let formattedNum = num.toFixed(2);
    if (numericPart.includes(',')) {
        const parts = formattedNum.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        formattedNum = parts.join('.');
    }

    return `${prefix}${formattedNum}${suffix}`;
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

