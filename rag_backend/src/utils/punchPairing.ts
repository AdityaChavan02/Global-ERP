/**
 * Turns a person's raw device scans into the day's punches.
 *
 * Three patterns, chosen per person:
 *  - DAY    office / housekeeping / custom day shift. The day's own scans only: first is the way in, last the
 *           way out. A lone scan from 12:00 is a way out (the morning scan was missed).
 *  - AUTO   operators who can work a day or a night shift. A day whose first scan is from 15:00 on, and which has
 *           no long daytime spread, is a night shift: the way out is the next morning's first scan (before
 *           14:00), which then does not count as that morning's way in. Otherwise it is a day shift.
 *  - DOUBLE full-day (24 hour) workers: day shift then night shift, two ins and two outs. Scans are paired in
 *           order (in, out, in, out), each pair belonging to the day of its way in.
 * Scans closer than 3 minutes (20 seconds for DOUBLE, where the way out and the next way in are a tap apart)
 * count once. A stray extra scan can no longer stretch a day to 24 hours or shift every later day.
 */

export type PunchMode = "DAY" | "AUTO" | "DOUBLE";

export interface PunchPair<T> {
    inAt: T | null;
    outAt: T | null;
}

export interface DayPunches<T> {
    /** The In / Out buttons the person pressed disagree with the order of the day, so the times were read instead. */
    mixedUp?: boolean;
    /** Read from the clock alone and could equally be the other kind of shift: HR should confirm it. */
    unsure?: "day" | "night";
    /** Every scan that belongs to the day (including a night shift's way out the next morning). */
    all: T[];
    pairs: PunchPair<T>[];
}

const IST_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const istKey = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const istMin = (d: Date) => {
    const x = new Date(d.getTime() + IST_MS);
    return x.getUTCHours() * 60 + x.getUTCMinutes();
};
/** A lone scan before this is a way in, from LONE_OUT_FROM a way out; between the two the pressed button decides. */
const LONE_IN_BEFORE = 12 * 60;
const LONE_OUT_FROM = 15 * 60;

/**
 * A day shift has one possible rhythm: the first scan of the day is the way in and the last is the way out. People
 * press the wrong button, so for day-shift staff the order of the day wins over the button. Only a single scan in
 * the middle of the day (12:00 to 15:00), which could be either, is taken as marked.
 */
function dayShift<T extends Scan>(own: T[]): DayPunches<T> {
    if (own.length === 1) {
        const at = istMin(own[0].punchAt);
        const dir = own[0].dir;
        const isOut = at < LONE_IN_BEFORE ? false : at >= LONE_OUT_FROM ? true : dir ? dir === "OUT" : true;
        return {
            all: own,
            mixedUp: !!dir && dir !== (isOut ? "OUT" : "IN"),
            pairs: [isOut ? { inAt: null, outAt: own[0] } : { inAt: own[0], outAt: null }],
        };
    }
    const first = own[0];
    const last = own[own.length - 1];
    return { all: own, mixedUp: first.dir === "OUT" || last.dir === "IN", pairs: [{ inAt: first, outAt: last }] };
}

const prevDayKey = (k: string) => new Date(new Date(`${k}T00:00:00Z`).getTime() - DAY_MS).toISOString().slice(0, 10);
const nextKey = (k: string) => new Date(new Date(`${k}T00:00:00Z`).getTime() + DAY_MS).toISOString().slice(0, 10);

/** Set from Policy Configuration (Biometric Device) at the start of each read. */
export const pairing = { dupMs: 3 * 60_000, minMs: 4 * 3_600_000, maxMs: 16 * 3_600_000 };
export function setPairingLimits(l: { dupSeconds?: number; minHours?: number; maxHours?: number }): void {
    if (l.dupSeconds && l.dupSeconds > 0) pairing.dupMs = l.dupSeconds * 1000;
    if (l.minHours && l.minHours > 0) pairing.minMs = l.minHours * 3_600_000;
    if (l.maxHours && l.maxHours > 0) pairing.maxMs = l.maxHours * 3_600_000;
}

/** `dir` is set only where the person chose In or Out (phone punch). Terminal scans have none. */
type Scan = { punchAt: Date; dir?: "IN" | "OUT" };

/** First scan not marked Out is the way in; last scan not marked In (and not that one) is the way out. */
function directed<T extends Scan>(scans: T[]): PunchPair<T> {
    const inAt = scans.find((p) => p.dir !== "OUT") ?? null;
    const after = inAt ? scans.slice(scans.indexOf(inAt) + 1) : scans;
    return { inAt, outAt: [...after].reverse().find((p) => p.dir !== "IN") ?? null };
}

function dedupe<T extends Scan>(sorted: T[], windowMs: number): T[] {
    const kept: T[] = [];
    for (const p of sorted) {
        const last = kept[kept.length - 1];
        // A quick In followed by Out (or the reverse), both chosen by the person, are two different punches.
        const opposite = !!p.dir && !!last?.dir && p.dir !== last.dir;
        // An Out and then an In seconds apart is a wrong key then the right one: the Out never happened.
        if (last && opposite && last.dir === "OUT" && p.dir === "IN" && p.punchAt.getTime() - last.punchAt.getTime() < windowMs) kept.pop();
        else if (last && !opposite && p.punchAt.getTime() - last.punchAt.getTime() < windowMs) continue;
        kept.push(p);
    }
    return kept;
}

export interface ChainOptions {
    /** Days (IST yyyy-mm-dd) the roster puts the person on a shift that starts in the evening. */
    nightDays?: Set<string>;
    /** Days the roster puts the person on a day shift. */
    dayDays?: Set<string>;
    /** Stretches already covered by an approved correction: scans inside them belong to that correction, not to the chain. */
    consumed?: { from: Date; to: Date }[];
}


/**
 * Scans carry no In/Out key, so read them as a chain on the 24 hour clock: a scan that is not the way out of the
 * shift before it starts a shift, and its way out is the last scan 4 to 16 hours later. 20:05 then 08:07 is a night
 * shift of the first day; 08:05 then 20:10 is a day shift. Where the roster says day or night for a date, that
 * decides which scan starts the shift, so people who rotate (two days, five nights) read correctly.
 */
function chainShifts<T extends Scan>(sorted: T[], dayKey: string, o: ChainOptions): DayPunches<T> {
    const scans = dedupe(sorted, pairing.dupMs).filter((p) => !o.consumed?.some((c) => p.punchAt >= c.from && p.punchAt <= c.to));
    const forced = new Set<T>();
    for (const k of o.nightDays ?? []) { const f = scans.find((p) => istKey(p.punchAt) === k && istMin(p.punchAt) >= 15 * 60); if (f) forced.add(f); }
    for (const k of o.dayDays ?? []) { const f = scans.find((p) => istKey(p.punchAt) === k && istMin(p.punchAt) >= 4 * 60 && istMin(p.punchAt) < 13 * 60); if (f) forced.add(f); }
    const rosterDay = (p: T) => {
        const k = istKey(p.punchAt);
        return !!(o.nightDays?.has(k) || o.dayDays?.has(k) || (istMin(p.punchAt) < 14 * 60 && o.nightDays?.has(prevDayKey(k))));
    };
    const shifts: PunchPair<T>[] = [];
    let i = 0;
    while (i < scans.length) {
        const s = scans[i];
        if (!forced.has(s) && rosterDay(s) && forced.size > 0) { i++; continue; } // a scan on a rostered day that is not its start
        let out: T | null = null;
        let j = i;
        for (let q = i + 1; q < scans.length; q++) {
            const dt = scans[q].punchAt.getTime() - s.punchAt.getTime();
            if (dt > pairing.maxMs || forced.has(scans[q])) break;
            if (dt >= pairing.minMs) { out = scans[q]; j = q; }
        }
        shifts.push({ inAt: s, outAt: out });
        if (out) { i = j + 1; continue; }
        i++;
        while (i < scans.length && scans[i].punchAt.getTime() - s.punchAt.getTime() < pairing.minMs) i++; // taps right after a lone scan
    }
    const mine = shifts.find((pr) => istKey(pr.inAt!.punchAt) === dayKey);
    if (!mine) return { all: [], pairs: [] };
    // A 10 to 14 hour stretch that starts near 08:00 or 20:00 fits a day shift and a night shift alike, so unless the
    // roster, a correction or an In/Out key anchors it, it is only a reading of the clock.
    let unsure: "day" | "night" | undefined;
    if (mine.outAt && !forced.has(mine.inAt!)) {
        const span = mine.outAt.punchAt.getTime() - mine.inAt!.punchAt.getTime();
        const at = istMin(mine.inAt!.punchAt);
        const inT = mine.inAt!.punchAt.getTime();
        const outT = mine.outAt.punchAt.getTime();
        // Only a neighbouring scan on either side makes the other reading possible.
        const neighbour = scans.some((p) => (p.punchAt.getTime() > outT && p.punchAt.getTime() - outT <= pairing.maxMs) || (p.punchAt.getTime() < inT && inT - p.punchAt.getTime() <= pairing.maxMs));
        if (neighbour && span >= 10 * 3_600_000 && span <= 14 * 3_600_000 && ((at >= 6 * 60 && at < 10 * 60) || (at >= 18 * 60 && at < 22 * 60))) unsure = at >= 15 * 60 ? "night" : "day";
    }
    return { all: [mine.inAt!, ...(mine.outAt ? [mine.outAt] : [])], pairs: [mine], unsure };
}

export function shiftPunches<T extends Scan>(punches: T[], dayKey: string, mode: PunchMode, opts: ChainOptions = {}): DayPunches<T> {
    const sorted = [...punches].sort((a, b) => a.punchAt.getTime() - b.punchAt.getTime());

    if (mode === "DAY") {
        const own = dedupe(sorted.filter((p) => istKey(p.punchAt) === dayKey), pairing.dupMs);
        if (own.length === 0) return { all: [], pairs: [] };
        return dayShift(own);
    }

    if (mode === "DOUBLE") {
        const all = dedupe(sorted, 20_000);
        const pairs: PunchPair<T>[] = [];
        let open: T | null = null;
        for (const p of all) {
            if (!open) { open = p; continue; }
            if (p.punchAt.getTime() - open.punchAt.getTime() > pairing.maxMs) {
                pairs.push({ inAt: open, outAt: null });
                open = p;
                continue;
            }
            pairs.push({ inAt: open, outAt: p });
            open = null;
        }
        if (open) pairs.push({ inAt: open, outAt: null });
        const mine = pairs.filter((pr) => istKey(pr.inAt!.punchAt) === dayKey);
        const used = new Set<T>();
        mine.forEach((pr) => { if (pr.inAt) used.add(pr.inAt); if (pr.outAt) used.add(pr.outAt); });
        return { all: all.filter((p) => used.has(p)), pairs: mine.slice(0, 2) };
    }

    if (!sorted.some((p) => p.dir)) return chainShifts(sorted, dayKey, opts);

    // AUTO: walk the calendar days in order so a night shift's way out is not mistaken for the next way in.
    const byDay = new Map<string, T[]>();
    for (const p of dedupe(sorted, pairing.dupMs)) {
        const k = istKey(p.punchAt);
        byDay.set(k, [...(byDay.get(k) ?? []), p]);
    }
    const keys = [...byDay.keys()].sort();
    if (keys.length === 0) return { all: [], pairs: [] };
    const result = new Map<string, { all: T[]; pair: PunchPair<T> | null }>();
    let prevKey: string | null = null;
    let prevNight = false;
    for (let k = keys[0]; k <= nextKey(keys[keys.length - 1]); k = nextKey(k)) {
        const scans = [...(byDay.get(k) ?? [])];
        if (prevNight && prevKey && scans.length > 0 && scans[0].dir === "OUT" && istMin(scans[0].punchAt) < 14 * 60) {
            const out = scans.shift()!;
            const prev = result.get(prevKey)!;
            prev.pair!.outAt = out;
            prev.all.push(out);
        }
        prevNight = false;
        if (scans.length === 0) { result.set(k, { all: [], pair: null }); prevKey = k; continue; }
        const first = scans[0];
        const last = scans[scans.length - 1];
        const spanMs = last.punchAt.getTime() - first.punchAt.getTime();
        // An evening start is a night shift, unless the person also marked Out that same day.
        if (first.dir === "IN" && !scans.some((p) => p.dir === "OUT") && istMin(first.punchAt) >= 15 * 60 && (scans.length === 1 || spanMs < 6 * 3_600_000)) {
            result.set(k, { all: [first], pair: { inAt: first, outAt: null } });
            prevNight = true;
        } else {
            result.set(k, { all: scans, pair: scans.some((p) => p.dir) ? directed(scans) : { inAt: first, outAt: scans.length > 1 ? last : null } });
        }
        prevKey = k;
    }
    const mine = result.get(dayKey);
    if (!mine || !mine.pair) return { all: [], pairs: [] };
    return { all: mine.all, pairs: [mine.pair] };
}
