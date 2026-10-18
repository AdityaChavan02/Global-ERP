import { describe, it, expect } from "vitest";
import { attendanceWindowStart, NIGHT_SHIFT_LEAD_MINUTES } from "../../src/services/biometricAttendance.service";

// Pure tests for the attendance-day window (no database). The bug these guard
// against: a night worker's 08:00 punch-out was filed under the next day's
// window, so it was read as a day worker's punch-in.

const DAY = new Date(2026, 9, 10); // 10 Oct 2026, local midnight
const DAY_SHIFT = { startTime: "08:00", crossesMidnight: false };
const NIGHT_SHIFT = { startTime: "20:00", crossesMidnight: true };
const CUTOFF = 5;

/** True when `punchAt` falls inside the window that starts at `start` and lasts 24 h. */
function inWindow(start: Date, punchAt: Date): boolean {
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return punchAt >= start && punchAt < end;
}

describe("attendanceWindowStart", () => {
    it("day shift opens at the org cutoff hour", () => {
        expect(attendanceWindowStart(DAY, DAY_SHIFT, CUTOFF).getHours()).toBe(CUTOFF);
    });

    it("night shift opens 6 hours before its start (20:00 -> 14:00)", () => {
        expect(NIGHT_SHIFT_LEAD_MINUTES).toBe(360);
        const start = attendanceWindowStart(DAY, NIGHT_SHIFT, CUTOFF);
        expect(start.getDate()).toBe(DAY.getDate());
        expect(start.getHours()).toBe(14);
    });

    it("a night worker's 20:00 in and 08:00 next-morning out land in the same attendance day", () => {
        const start = attendanceWindowStart(DAY, NIGHT_SHIFT, CUTOFF);
        const punchIn = new Date(2026, 9, 10, 20, 0, 0);
        const punchOut = new Date(2026, 9, 11, 8, 0, 0);
        expect(inWindow(start, punchIn)).toBe(true);
        expect(inWindow(start, punchOut)).toBe(true);
    });

    it("the next attendance day does not claim that night's punch-out", () => {
        const nextStart = attendanceWindowStart(new Date(2026, 9, 11), NIGHT_SHIFT, CUTOFF);
        expect(inWindow(nextStart, new Date(2026, 9, 11, 8, 0, 0))).toBe(false);
    });

    it("a day worker's 08:00 punch-in is inside the day window, not a night punch-out", () => {
        const start = attendanceWindowStart(DAY, DAY_SHIFT, CUTOFF);
        expect(inWindow(start, new Date(2026, 9, 10, 8, 0, 0))).toBe(true);
        // the night-shift window for the same date does not look like a punch-out at 08:00 that day
        const nightStart = attendanceWindowStart(DAY, NIGHT_SHIFT, CUTOFF);
        expect(inWindow(nightStart, new Date(2026, 9, 10, 8, 0, 0))).toBe(false);
    });
});
