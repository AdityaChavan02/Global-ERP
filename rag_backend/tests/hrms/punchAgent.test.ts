import { describe, expect, it } from "vitest";
import { newRecords } from "../../src/agent/punchAgent";

/** The punch agent sends each record once: what the terminal added since last time, and nothing else. */
describe("newRecords", () => {
    const at = (m: number) => ({ punchAt: new Date(Date.UTC(2026, 10, 29, 4, m)) });
    const log = [at(0), at(1), at(2), at(3)];
    const start = new Date(Date.UTC(2026, 10, 1));

    it("sends only what was added after the number already sent", () => {
        expect(newRecords(log, { sent: 3 }, start)).toEqual([log[3]]);
        expect(newRecords(log, { sent: 4 }, start)).toEqual([]);
    });
    it("still sends a new record whose clock is behind", () => {
        const withEarly = [...log, at(1)];
        expect(newRecords(withEarly, { sent: 4, lastPunchAt: at(3).punchAt.toISOString() }, start)).toHaveLength(1);
    });
    it("uses the last time sent on the first run and after the terminal's log was cleared", () => {
        expect(newRecords(log, { lastPunchAt: at(1).punchAt.toISOString() }, start)).toEqual([log[2], log[3]]);
        expect(newRecords([at(5)], { sent: 400, lastPunchAt: at(3).punchAt.toISOString() }, start)).toHaveLength(1);
    });
    it("never sends anything older than the start date", () => {
        expect(newRecords(log, {}, at(2).punchAt)).toEqual([log[2], log[3]]);
    });
});
