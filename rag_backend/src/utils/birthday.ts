/** Month and day from a free-text date of birth: ISO (YYYY-MM-DD) or Indian DD-MM-YYYY / DD/MM/YYYY. Null for anything else. */
export function birthMonthDay(s: string | null | undefined): { m: number; d: number } | null {
    if (!s) return null;
    const iso = String(s).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) return { m: Number(iso[2]), d: Number(iso[3]) };
    const dmy = String(s).match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) return { m: Number(dmy[2]), d: Number(dmy[1]) };
    return null;
}
