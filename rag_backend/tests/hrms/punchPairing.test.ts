import { describe, it, expect } from "vitest";
import { dayShiftPunches } from "../../src/services/biometricAttendance.service";
import { readByTimes as shiftPunches } from "../../src/utils/punchPairing";
import { customShiftOf } from "../../src/utils/customShift";

// India time to an instant
const ist = (d: string, hhmm: string) => ({ punchAt: new Date(`${d}T${hhmm}:00+05:30`) });

describe("day-shift punch pairing", () => {
    it("a lone evening scan is a way out with a blank way in", () => {
        const r = dayShiftPunches([ist("2026-11-13", "18:07")], "2026-11-13");
        expect(r.inAt).toBeNull();
        expect(r.outAt).not.toBeNull();
    });

    it("the next morning's scan stays on its own day as the way in", () => {
        const punches = [ist("2026-11-13", "18:07"), ist("2026-11-14", "09:43"), ist("2026-11-14", "18:15"), ist("2026-11-15", "09:49")];
        const d14 = dayShiftPunches(punches, "2026-11-14");
        expect(d14.inAt!.punchAt.toISOString()).toBe(new Date("2026-11-14T09:43:00+05:30").toISOString());
        expect(d14.outAt!.punchAt.toISOString()).toBe(new Date("2026-11-14T18:15:00+05:30").toISOString());
        const d15 = dayShiftPunches(punches, "2026-11-15");
        expect(d15.inAt).not.toBeNull();
        expect(d15.outAt).toBeNull();
    });

    it("a lone morning scan is a way in", () => {
        const r = dayShiftPunches([ist("2026-11-15", "09:49")], "2026-11-15");
        expect(r.inAt).not.toBeNull();
        expect(r.outAt).toBeNull();
    });

    it("a double tap counts once", () => {
        const r = dayShiftPunches([ist("2026-11-15", "09:30"), ist("2026-11-15", "09:31")], "2026-11-15");
        expect(r.all).toHaveLength(1);
        expect(r.outAt).toBeNull();
    });

    it("first scan in, last scan out when there are several", () => {
        const r = dayShiftPunches([ist("2026-11-15", "09:30"), ist("2026-11-15", "13:00"), ist("2026-11-15", "18:40")], "2026-11-15");
        expect(r.inAt!.punchAt.getTime()).toBeLessThan(r.outAt!.punchAt.getTime());
        expect(r.all).toHaveLength(3);
    });
});

describe("custom shift class", () => {
    it("a 12 hour shift from 08:30 ends at 20:30 and is a full day only after about 11:30 hours", () => {
        const s = customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "08:30", customShiftEnd: "20:30" })!;
        expect(s.lengthHours).toBe(12);
        expect(s.crossesMidnight).toBe(false);
        expect(s.minDailyHours).toBe(11.5);
        expect(s.startMinutes).toBe(510);
    });
    it("an overnight shift crosses midnight", () => {
        const s = customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "20:00", customShiftEnd: "08:00" })!;
        expect(s.crossesMidnight).toBe(true);
        expect(s.lengthHours).toBe(12);
    });
    it("is ignored for other classes and bad times", () => {
        expect(customShiftOf({ employeeClass: "OFFICE_STAFF", customShiftStart: "08:30", customShiftEnd: "20:30" })).toBeNull();
        expect(customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "8am", customShiftEnd: "20:30" })).toBeNull();
    });
});

describe("a chosen In or Out is respected", () => {
    const p = (time: string, dir?: "IN" | "OUT") => ({ punchAt: new Date(`2026-11-30T${time}:00+05:30`), dir });
    const pair = (list: ReturnType<typeof p>[], mode: "DAY" | "AUTO" = "DAY") => shiftPunches(list, "2026-11-30", mode).pairs[0];

    it("a lone afternoon In is a way in, not a way out", () => {
        expect(pair([p("13:10", "IN")])).toMatchObject({ inAt: { dir: "IN" }, outAt: null });
        expect(pair([p("13:10", "IN")], "AUTO")).toMatchObject({ inAt: { dir: "IN" }, outAt: null });
    });
    it("an afternoon In and an Out the same evening stay one day, for night-capable staff too", () => {
        const r = pair([p("15:30", "IN"), p("17:00", "OUT")], "AUTO");
        expect(r.inAt?.dir).toBe("IN");
        expect(r.outAt?.dir).toBe("OUT");
    });
    // Changed 2026-12-05: people press the wrong button, so a day shift's morning scan is the way in.
    it("a lone morning Out from a day-shift person is read as the way in", () => {
        expect(pair([p("09:05", "OUT")])).toMatchObject({ inAt: { dir: "OUT" }, outAt: null });
    });
    it("In then Out a minute apart are both kept", () => {
        const r = pair([p("09:00", "IN"), p("09:01", "OUT")]);
        expect(r.inAt && r.outAt).toBeTruthy();
    });
    it("a terminal scan in the morning and a phone Out in the evening make one day", () => {
        const r = pair([p("09:00"), p("18:05", "OUT")]);
        expect(r.inAt?.dir).toBeUndefined();
        expect(r.outAt?.dir).toBe("OUT");
    });
});

describe("day-shift staff pressing the wrong button", () => {
    const at = (hhmm: string, dir: "IN" | "OUT") => ({ ...ist("2026-11-16", hhmm), dir });
    const run = (...scans: ReturnType<typeof at>[]) => shiftPunches(scans, "2026-11-16", "DAY");

    it("Out pressed in the morning and In in the evening is still in then out", () => {
        const r = run(at("09:30", "OUT"), at("18:05", "IN"));
        expect(r.pairs[0].inAt!.punchAt).toEqual(ist("2026-11-16", "09:30").punchAt);
        expect(r.pairs[0].outAt!.punchAt).toEqual(ist("2026-11-16", "18:05").punchAt);
        expect(r.mixedUp).toBe(true);
    });
    it("In pressed twice still gives a way out", () => {
        expect(run(at("09:30", "IN"), at("18:05", "IN")).pairs[0].outAt).not.toBeNull();
    });
    it("a lone evening scan marked In is a way out; a lone morning scan marked Out is a way in", () => {
        expect(run(at("18:05", "IN")).pairs[0].inAt).toBeNull();
        expect(run(at("09:20", "OUT")).pairs[0].outAt).toBeNull();
    });
    it("a lone midday scan is taken as marked", () => {
        expect(run(at("13:00", "IN")).pairs[0].inAt).not.toBeNull();
        expect(run(at("13:00", "OUT")).pairs[0].outAt).not.toBeNull();
    });
});

describe("a wrong key then the right one", () => {
    const p = (time: string, dir: "IN" | "OUT") => ({ punchAt: new Date(`2026-11-30T${time}:00+05:30`), dir });
    it("an Out followed seconds later by an In is just the In", () => {
        const r = shiftPunches([p("08:30", "OUT"), p("08:31", "IN"), p("20:30", "OUT")], "2026-11-30", "DAY").pairs[0];
        expect(r.inAt!.dir).toBe("IN");
        expect(r.inAt!.punchAt.toISOString()).toBe(new Date("2026-11-30T08:31:00+05:30").toISOString());
        expect(r.outAt!.dir).toBe("OUT");
    });
});

describe("a night run with a wrong key pressed on one morning", () => {
    // In about 19:50, out about 08:05 the next morning. The first morning's scan was marked In by mistake.
    const s = (day: string, time: string, dir: "IN" | "OUT") => ({ punchAt: new Date(`2026-12-${day}T${time}:00+05:30`), dir });
    const scans = [s("04", "19:48", "IN"), s("05", "08:03", "IN"), s("05", "19:44", "IN"), s("06", "08:07", "OUT"), s("06", "19:51", "IN"), s("07", "08:05", "OUT"), s("07", "19:46", "IN"), s("08", "08:07", "OUT")];
    it("every way out stays with the night it ended, on every day after the wrong key", () => {
        for (const [day, out] of [["04", "05T08:03"], ["05", "06T08:07"], ["06", "07T08:05"], ["07", "08T08:07"]]) {
            const r = shiftPunches(scans, `2026-12-${day}`, "AUTO").pairs[0];
            expect(r.outAt!.punchAt.toISOString()).toBe(new Date(`2026-12-${out}:00+05:30`).toISOString());
        }
    });
});
