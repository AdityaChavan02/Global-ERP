/**
 * Holiday rules that never need a yearly edit:
 *  - fixed-date holidays (26 Jan, 1 May, 15 Aug)
 *  - Diwali, whose date moves every year with the lunar calendar.
 *
 * Diwali (Lakshmi Pujan) is the day on which the Ashwin new moon (amavasya) is
 * running at the evening pradosh hour (about 18:30 IST). The new moon instant
 * comes from the standard Meeus series, good to a couple of minutes - plenty
 * for picking a calendar day. HR can still edit or delete any generated
 * holiday in the calendar; this only saves them from entering it by hand.
 */

export interface PlainDate {
    year: number;
    month: number; // 1-12
    day: number;
}

export interface GeneratedHoliday {
    date: PlainDate;
    name: string;
    type: "GOVT" | "COMPANY";
}

const RAD = Math.PI / 180;
const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const PRADOSH_IST_MINUTES = 18 * 60 + 30;
// Tithi (lunar day) length is about 24h on average; the amavasya tithi is
// treated as the 24h ending at the new moon instant.
const TITHI_MS = 24 * 3600 * 1000;

const sin = (deg: number) => Math.sin(deg * RAD);

/** Julian Ephemeris Day of the mean-corrected new moon with index k (Meeus ch. 49). */
function newMoonJde(k: number): number {
    const T = k / 1236.85;
    let jde =
        2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
    const E = 1 - 0.002516 * T - 0.0000074 * T * T;
    const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
    const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
    const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
    const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;

    jde +=
        -0.4072 * sin(Mp) +
        0.17241 * E * sin(M) +
        0.01608 * sin(2 * Mp) +
        0.01039 * sin(2 * F) +
        0.00739 * E * sin(Mp - M) -
        0.00514 * E * sin(Mp + M) +
        0.00208 * E * E * sin(2 * M) -
        0.00111 * sin(Mp - 2 * F) -
        0.00057 * sin(Mp + 2 * F) +
        0.00056 * E * sin(2 * Mp + M) -
        0.00042 * sin(3 * Mp) +
        0.00042 * E * sin(M + 2 * F) +
        0.00038 * E * sin(M - 2 * F) -
        0.00024 * E * sin(2 * Mp - M) -
        0.00017 * sin(Om) -
        0.00007 * sin(Mp + 2 * M) +
        0.00004 * sin(2 * Mp - 2 * F) +
        0.00004 * sin(3 * M) +
        0.00003 * sin(Mp + M - 2 * F) +
        0.00003 * sin(2 * Mp + 2 * F) -
        0.00003 * sin(Mp + M + 2 * F) +
        0.00003 * sin(Mp - M + 2 * F) -
        0.00002 * sin(Mp - M - 2 * F) -
        0.00002 * sin(3 * Mp + M) +
        0.00002 * sin(4 * Mp);
    return jde;
}

/** New-moon instants (epoch ms, UT) that fall inside [fromMs, toMs]. */
function newMoonsBetween(fromMs: number, toMs: number): number[] {
    const out: number[] = [];
    const yearFrac = new Date(fromMs).getUTCFullYear() + new Date(fromMs).getUTCMonth() / 12;
    const kStart = Math.floor((yearFrac - 2000) * 12.3685) - 1;
    for (let k = kStart; k < kStart + 6; k++) {
        const jde = newMoonJde(k);
        // JDE is in dynamical time; subtract ~69s of delta-T to get UT, then convert to epoch ms.
        const ms = (jde - 2440587.5) * 86400000 - 69000;
        if (ms >= fromMs && ms <= toMs) out.push(ms);
    }
    return out;
}

function istParts(ms: number): { date: PlainDate; minutes: number } {
    const d = new Date(ms + IST_OFFSET_MS);
    return {
        date: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() },
        minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    };
}

/** Lakshmi Pujan (main Diwali day) for a calendar year, as an IST calendar date. */
export function diwaliLakshmiPujan(year: number): PlainDate {
    // Ashwin amavasya always falls between mid-October and mid-November. When two
    // new moons fall in that window the later one is Diwali (the earlier is Mahalaya).
    const from = Date.UTC(year, 9, 14);
    const to = Date.UTC(year, 10, 15);
    const moons = newMoonsBetween(from, to);
    const moon = moons[moons.length - 1];
    const tithiStart = moon - TITHI_MS;
    // Pradosh of the IST day D is D 18:30 IST. Find the day whose pradosh falls inside the tithi.
    const base = Date.UTC(year, 9, 1) - IST_OFFSET_MS;
    for (let day = 0; day < 70; day++) {
        const pradosh = base + day * 86400000 + PRADOSH_IST_MINUTES * 60000;
        if (pradosh >= tithiStart && pradosh <= moon) return istParts(pradosh).date;
    }
    return istParts(moon).date;
}

export function addDays(d: PlainDate, n: number): PlainDate {
    const t = new Date(Date.UTC(d.year, d.month - 1, d.day + n));
    return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

const DIWALI_NAMES = [
    "Diwali - Lakshmi Pujan",
    "Diwali - Padwa / Govardhan Puja",
    "Diwali - Bhau Beej (day 3)",
    "Diwali - Bhau Beej (day 4)",
];

export const FIXED_HOLIDAYS: { month: number; day: number; name: string }[] = [
    { month: 1, day: 26, name: "Republic Day" },
    { month: 5, day: 1, name: "Maharashtra Day / Labour Day" },
    { month: 8, day: 15, name: "Independence Day" },
];

/** Every holiday HR should not have to type in for a year. */
export function generatedHolidaysForYear(year: number, diwaliDays = 4): GeneratedHoliday[] {
    const out: GeneratedHoliday[] = FIXED_HOLIDAYS.map((h) => ({
        date: { year, month: h.month, day: h.day },
        name: h.name,
        type: "GOVT" as const,
    }));
    const first = diwaliLakshmiPujan(year);
    const n = Math.max(0, Math.min(Math.floor(diwaliDays), DIWALI_NAMES.length));
    for (let i = 0; i < n; i++) {
        out.push({ date: addDays(first, i), name: DIWALI_NAMES[i], type: "COMPANY" });
    }
    return out;
}

export function toDateKey(d: PlainDate): string {
    return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}
