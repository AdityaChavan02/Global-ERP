import { describe, it, expect } from "vitest";
import { dayShiftPunches } from "../../src/services/biometricAttendance.service";
import { shiftPunches } from "../../src/utils/punchPairing";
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
    it("a 12 hour shift from 08:30 ends at 20:30 and is a full day only after about 11:45 hours", () => {
        const s = customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "08:30", customShiftEnd: "20:30" })!;
        expect(s.lengthHours).toBe(12);
        expect(s.crossesMidnight).toBe(false);
        expect(s.minDailyHours).toBe(11.75);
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
    it("a lone morning Out is a way out", () => {
        expect(pair([p("09:05", "OUT")])).toMatchObject({ inAt: null, outAt: { dir: "OUT" } });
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
