import { describe, it, expect } from "vitest";
import { dayShiftPunches } from "../../src/services/biometricAttendance.service";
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
