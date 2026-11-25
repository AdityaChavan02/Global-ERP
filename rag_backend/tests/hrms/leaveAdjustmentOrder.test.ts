import { describe, it, expect } from "vitest";
import { runArrearsYear } from "../../src/services/arrears.service";
import { runLeaveLedger } from "../../src/services/payrollLedger.service";

/**
 * The order lost days are made good, as HR described it:
 *  - a day the person APPLIED leave for is paid from earned leave (it is an approved-leave day, never a lost day);
 *  - a day they were absent WITHOUT applying is first covered by arrears (weekly offs worked), then by earned leave;
 *  - only what is left after both is loss of pay.
 */
function month(opts: { earned?: number; absences: number; leaveDays: number; generated: number; openingLeave?: number; openingArrears?: number }) {
    const arrears = runArrearsYear([
        { year: 2026, month: 11, earned: (opts.openingArrears ?? 0) + (opts.earned ?? 0), absences: opts.absences, leaveDays: opts.leaveDays },
    ])[0];
    const leave = runLeaveLedger(opts.openingLeave ?? 0, [
        { year: 2026, month: 11, generated: opts.generated, entryUtilised: null, leaveDays: opts.leaveDays, lostAfterArrears: arrears.absences - arrears.adjusted, autoAdjust: true },
    ])[0];
    return { arrears, leave };
}

describe("order of adjustment", () => {
    it("an absent day with leave applied comes from earned leave only; arrears are not touched", () => {
        // 1 day approved leave, no unapplied absence, 2 arrear days in hand
        const r = month({ earned: 2, absences: 0, leaveDays: 1, generated: 1, openingLeave: 2 });
        expect(r.arrears.adjusted).toBe(0);
        expect(r.arrears.closing).toBe(2);
        expect(r.leave.taken).toBe(1);
        expect(r.leave.adjusted).toBe(0);
        expect(r.leave.closing).toBe(2); // 2 + 1 generated - 1 taken
        expect(r.leave.lop).toBe(0);
    });
    it("an absent day with no leave applied uses arrears first", () => {
        const r = month({ earned: 1, absences: 1, leaveDays: 0, generated: 1, openingLeave: 3 });
        expect(r.arrears.adjusted).toBe(1);
        expect(r.leave.adjusted).toBe(0);
        expect(r.leave.closing).toBe(4); // leave untouched
        expect(r.leave.lop).toBe(0);
    });
    it("then earned leave, and only the rest is loss of pay", () => {
        const r = month({ earned: 0.5, absences: 3, leaveDays: 0, generated: 1, openingLeave: 1 });
        expect(r.arrears.adjusted).toBe(0.5); // arrears first
        expect(r.leave.adjusted).toBe(2); // then leave (1 brought forward + 1 generated)
        expect(r.leave.lop).toBe(0.5); // the rest
    });
    it("a person with both an applied leave and an unapplied absence: leave pays the applied day, arrears the other", () => {
        const r = month({ earned: 1, absences: 1, leaveDays: 1, generated: 1, openingLeave: 1 });
        expect(r.arrears.adjusted).toBe(1);
        expect(r.leave.taken).toBe(1);
        expect(r.leave.adjusted).toBe(0);
        expect(r.leave.closing).toBe(1); // 1 + 1 - 1
        expect(r.leave.lop).toBe(0);
    });
    it("with no arrears and no leave left, the day is loss of pay", () => {
        const r = month({ absences: 2, leaveDays: 0, generated: 0, openingLeave: 0 });
        expect(r.leave.lop).toBe(2);
    });
    it("arrears carry to a later month", () => {
        const ys = runArrearsYear([
            { year: 2026, month: 10, earned: 2, absences: 0 },
            { year: 2026, month: 11, earned: 0, absences: 1.5 },
        ]);
        expect(ys[0].closing).toBe(2);
        expect(ys[1].adjusted).toBe(1.5);
        expect(ys[1].closing).toBe(0.5);
    });
});
