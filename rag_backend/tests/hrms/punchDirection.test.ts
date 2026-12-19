import { describe, expect, it } from "vitest";
import { directionOf } from "../../src/services/biometricAttendance.service";

const direct = (status: string) => ({ deviceStatus: status, verifyMode: "1", rawLine: `3\t2026-12-10 19:59:00\t${status}\t1\t0\t\t\t0\t0` });
const agent = (state: string) => ({ deviceStatus: "0", verifyMode: state, rawLine: `3\t2026-12-08 19:59:00\t0\t${state}` });

describe("which way a scan is", () => {
    it("takes the state from the status when the terminal sends the line itself", () => {
        expect(directionOf(direct("0"), true, true)).toBe("IN");
        expect(directionOf(direct("1"), true, true)).toBe("OUT");
        expect(directionOf(direct("4"), true, true)).toBe("IN");
        expect(directionOf(direct("5"), true, true)).toBe("OUT");
    });
    it("takes the state from the next column on the office agent's lines", () => {
        expect(directionOf(agent("0"), true, true)).toBe("IN");
        expect(directionOf(agent("1"), true, true)).toBe("OUT");
    });
});
