const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const monthOf = (instant: Date) => {
    const [y, m] = new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 7).split("-").map(Number);
    return { y, m };
};

/**
 * The India calendar months that a span of time touches, from the first instant of the first to the last of the last.
 * Penalties depend on everything earlier in the month, so they are only ever recalculated over whole months.
 */
export function wholeMonths(range: { from: Date; to: Date }): { from: Date; to: Date } {
    const a = monthOf(range.from), b = monthOf(range.to);
    return {
        from: new Date(Date.UTC(a.y, a.m - 1, 1) - IST_OFFSET_MS),
        to: new Date(Date.UTC(b.y, b.m, 1) - IST_OFFSET_MS - 1),
    };
}
