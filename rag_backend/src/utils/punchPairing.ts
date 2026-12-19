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
    /** Why the keys pressed do not add up to a clean in and out, in words for the department head. */
    doubt?: string;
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

function dedupe<T extends Scan>(sorted: T[], windowMs: number, keepBothKeys = false): T[] {
    const kept: T[] = [];
    for (const p of sorted) {
        const last = kept[kept.length - 1];
        // A quick In followed by Out (or the reverse), both chosen by the person, are two different punches.
        const opposite = !!p.dir && !!last?.dir && p.dir !== last.dir;
        // An Out and then an In seconds apart is a wrong key then the right one: the Out never happened.
        if (!keepBothKeys && last && opposite && last.dir === "OUT" && p.dir === "IN" && p.punchAt.getTime() - last.punchAt.getTime() < windowMs) kept.pop();
        else if (last && !opposite && p.punchAt.getTime() - last.punchAt.getTime() < windowMs) continue;
        kept.push(p);
    }
    return kept;
}

export interface ChainOptions {
    /** A day before the key-decides rule began: read by the times, as it was. */
    timesOnly?: boolean;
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
    const all = dedupe(sorted, pairing.dupMs).filter((p) => !o.consumed?.some((c) => p.punchAt >= c.from && p.punchAt <= c.to));
    // A run of shifts starts with the first scan after a day off (no scan for 20 hours or more): an evening scan starts a
    // night run, a morning scan a day run, and the run keeps that rhythm from there. Reading from an arbitrary scan
    // instead (the start of the window) flips a 12-hour night run into day shifts and puts each way out on the next day.
    let from = 0;
    for (let q = 1; q < all.length; q++) {
        if (istKey(all[q].punchAt) > dayKey) break;
        if (all[q].punchAt.getTime() - all[q - 1].punchAt.getTime() >= 20 * 3_600_000) from = q;
    }
    const scans = all.slice(from);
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

/**
 * Owner's rule: the key pressed decides. When every scan carries In or Out, In goes in the way-in column and Out in the
 * way-out column; nothing is moved. What does not add up is described in `doubt`, with what the times suggest, for the
 * department head to confirm or correct. Scans without a key are still read by their times.
 */
export function shiftPunches<T extends Scan>(punches: T[], dayKey: string, mode: PunchMode, opts: ChainOptions = {}): DayPunches<T> {
    if (opts.timesOnly || punches.length === 0 || !punches.every((p) => p.dir)) return readByTimes(punches, dayKey, mode, opts);
    const read = byKeys(punches, dayKey, mode, opts);
    const guess = readByTimes(punches, dayKey, mode, opts).pairs[0];
    const mine = read.pairs[0];
    const differs = !!guess && (guess.inAt?.punchAt.getTime() !== mine?.inAt?.punchAt.getTime() || guess.outAt?.punchAt.getTime() !== mine?.outAt?.punchAt.getTime());
    if (!differs || !read.doubt) return read;
    const at = (p: T | null) => (p ? `${istKey(p.punchAt).slice(5).split("-").reverse().join("/")} ${hhmm(p.punchAt)}` : "none");
    return { ...read, doubt: `${read.doubt} By the times it looks like in ${at(guess.inAt)}, out ${at(guess.outAt)}.` };
}

const hhmm = (d: Date) => `${String(Math.floor(istMin(d) / 60)).padStart(2, "0")}:${String(istMin(d) % 60).padStart(2, "0")}`;

function byKeys<T extends Scan>(punches: T[], dayKey: string, mode: PunchMode, o: ChainOptions): DayPunches<T> {
    const window = mode === "DOUBLE" ? 20_000 : pairing.dupMs;
    const scans: T[] = [];
    for (const p of [...punches].sort((a, b) => a.punchAt.getTime() - b.punchAt.getTime())) {
        const last = scans[scans.length - 1];
        if (last && last.dir === p.dir && p.punchAt.getTime() - last.punchAt.getTime() < window) continue; // the same key tapped twice
        if (!o.consumed?.some((c) => p.punchAt >= c.from && p.punchAt <= c.to)) scans.push(p);
    }
    const shifts: PunchPair<T>[] = [];
    const since = (a: T, b: T) => b.punchAt.getTime() - a.punchAt.getTime();
    let open: T | null = null;
    for (const p of scans) {
        if (p.dir === "IN") {
            if (open && since(open, p) < pairing.minMs) continue; // pressed In again soon after: the first stands
            if (open) shifts.push({ inAt: open, outAt: null });
            open = p;
        } else if (open && since(open, p) <= pairing.maxMs) {
            shifts.push({ inAt: open, outAt: p });
            open = null;
        } else {
            if (open) { shifts.push({ inAt: open, outAt: null }); open = null; }
            const last = shifts[shifts.length - 1];
            if (last?.inAt && last.outAt && since(last.inAt, p) <= pairing.maxMs) last.outAt = p; // a later Out: the last one stands
            else shifts.push({ inAt: null, outAt: p });
        }
    }
    if (open) shifts.push({ inAt: open, outAt: null });

    const mine = shifts.filter((x) => istKey((x.inAt ?? x.outAt)!.punchAt) === dayKey);
    if (mine.length === 0) return { all: [], pairs: [] };
    const used = mine.flatMap((x) => [x.inAt, x.outAt]).filter((p): p is T => !!p);
    const inAt = mine.find((x) => x.inAt)?.inAt ?? null;
    let outAt = [...mine].reverse().find((x) => x.outAt)?.outAt ?? null;
    if (inAt && outAt && outAt.punchAt < inAt.punchAt) outAt = null; // an earlier Out is not the end of a later In
    const stray = mine.filter((x) => !x.inAt && inAt && x.outAt!.punchAt < inAt.punchAt).map((x) => `An Out at ${hhmm(x.outAt!.punchAt)} has no In before it.`);
    const long = !!inAt && !!outAt && since(inAt, outAt) > pairing.maxMs;
    const pairs = long ? mine.slice(0, 2) : [{ inAt, outAt }];
    const doubt = [...stray, !inAt ? "Out pressed with no In before it." : "", !outAt ? "No Out after the In." : ""].filter(Boolean).join(" ");
    return { all: used, pairs, doubt: doubt || undefined };
}

export function readByTimes<T extends Scan>(punches: T[], dayKey: string, mode: PunchMode, opts: ChainOptions = {}): DayPunches<T> {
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

    return keyedShifts(sorted, dayKey, opts);
}

/** Rest needed between two shifts of someone who is not a double-shift worker. */
const MIN_REST_MS = 3_600_000;
const SHORT_STINT_MS = 15 * 60_000;
/** A scan this close to the start or end of a shift is an extra tap, not a shift of its own. */
const EXTRA_TAP_MS = 2 * 3_600_000;

/**
 * Scans with In / Out keys, for people who work days or nights. Keys are pressed wrongly often, so the times make the
 * pairs (a way out is 4 to 16 hours after its way in) and the keys only choose between readings: of all the ways to
 * pair the scans, take the one with the most shifts that agree best with the keys and the roster. One wrong key can no
 * longer turn a night into a day, or push every later way out onto the next day.
 */
function keyedShifts<T extends Scan>(sorted: T[], dayKey: string, o: ChainOptions): DayPunches<T> {
    // An Out and an In a moment apart are both kept: leaving a night and starting the day is exactly that.
    const scans = dedupe(sorted, pairing.dupMs, true).filter((p) => !o.consumed?.some((c) => p.punchAt >= c.from && p.punchAt <= c.to));
    const t = scans.map((p) => p.punchAt.getTime());
    const key = (p: T, want: "IN" | "OUT") => (!p.dir ? 0 : p.dir === want ? 1 : -1);
    const rostered = (p: T) => {
        const k = istKey(p.punchAt);
        const at = istMin(p.punchAt);
        return (o.nightDays?.has(k) && at >= 15 * 60) || (o.dayDays?.has(k) && at >= 4 * 60 && at < 13 * 60) ? 1 : 0;
    };
    const best = new Array<number>(scans.length + 1).fill(0);
    const outOf = new Array<number>(scans.length).fill(-1);
    const after = (j: number) => { let k = j + 1; while (k < scans.length && t[k] - t[j] < MIN_REST_MS && !(scans[j].dir === "OUT" && scans[k].dir === "IN")) k++; return k; };
    for (let i = scans.length - 1; i >= 0; i--) {
        best[i] = best[i + 1];
        for (let j = i + 1; j < scans.length && t[j] - t[i] <= pairing.maxMs; j++) {
            const agree = key(scans[i], "IN") + key(scans[j], "OUT");
            // A short stint counts only inside one day, half an hour or more, with the keys not both against it.
            const short = t[j] - t[i] < pairing.minMs;
            if (short && (t[j] - t[i] < SHORT_STINT_MS || agree < 0 || istKey(scans[i].punchAt) !== istKey(scans[j].punchAt))) continue;
            const score = (short ? 5 : 30) + 10 * agree + 10 * rostered(scans[i]) + (scans.length - i) / 1000 + best[after(j)];
            if (score >= best[i]) { best[i] = score; outOf[i] = j; }
        }
    }
    const shifts: [number, number][] = [];
    for (let i = 0; i < scans.length; ) {
        if (outOf[i] < 0) { i++; continue; }
        shifts.push([i, outOf[i]]);
        i = after(outOf[i]);
    }
    const mine = shifts.filter(([i]) => istKey(scans[i].punchAt) === dayKey);
    if (mine.length) {
        const mixedUp = mine.some(([a, b]) => scans[a].dir === "OUT" || scans[b].dir === "IN");
        // Stepping out and back is still one day: the first way in and the last way out are what show. A stretch longer
        // than one shift can be is two shifts (a day and then a night), and both stay.
        const [i, j] = [mine[0][0], mine[mine.length - 1][1]];
        const pairs = t[j] - t[i] <= pairing.maxMs
            ? [{ inAt: scans[i], outAt: scans[j] }]
            : [{ inAt: scans[i], outAt: scans[mine[0][1]] }, { inAt: scans[mine[1][0]], outAt: scans[j] }];
        return { all: pairs.flatMap((p) => [p.inAt, p.outAt]), pairs, mixedUp };
    }
    // No complete shift began today: a lone scan, unless it is only an extra tap around a shift.
    const lone = scans.filter((p, i) => istKey(p.punchAt) === dayKey && !shifts.some(([a, b]) => (i >= a && i <= b) || Math.abs(t[i] - t[a]) < EXTRA_TAP_MS || Math.abs(t[i] - t[b]) < EXTRA_TAP_MS));
    if (lone.length === 0) return { all: [], pairs: [] };
    // An evening scan is the start of a night whose way out has not been read yet; earlier in the day the key says.
    const first = lone[0];
    const isOut = first.dir === "OUT" && istMin(first.punchAt) < LONE_OUT_FROM;
    return { all: lone, pairs: [isOut ? { inAt: null, outAt: first } : { inAt: first, outAt: null }], mixedUp: first.dir === "OUT" && !isOut };
}
