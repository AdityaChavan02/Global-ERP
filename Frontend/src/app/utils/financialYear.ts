/** The day as YYYY-MM-DD in the viewer's own time zone. toISOString() would give the day before in India. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The April-to-March year a date falls in, named by the year it starts. */
export const financialYearOf = (d: Date) => (d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1);

/** Its twelve months in order; m is 0 for January. */
export const financialYearMonths = (start: number) => Array.from({ length: 12 }, (_, i) => ({ y: i < 9 ? start : start + 1, m: (i + 3) % 12 }));
