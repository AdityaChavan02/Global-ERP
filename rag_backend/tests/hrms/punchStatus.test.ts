import { describe, expect, it } from "vitest";
import { shiftPunches, type PunchMode } from "../../src/utils/punchPairing";

const scan = (text: string) => {
    const [d, hm, key] = text.split(" ");
    return { punchAt: new Date(`2026-11-${d}T${hm}:00+05:30`), dir: key.toUpperCase() as "IN" | "OUT" };
};
const at = (p: { punchAt: Date } | null | undefined) => (p ? new Date(p.punchAt.getTime() + 19_800_000).toISOString().slice(8, 16).replace("T", " ") : null);
const read = (scans: string[], day: string, mode: PunchMode = "AUTO") => {
    const r = shiftPunches(scans.map(scan), `2026-11-${day}`, mode);
    return { in: at(r.pairs[0]?.inAt), out: at(r.pairs[0]?.outAt), doubt: r.doubt };
};

describe("the key pressed decides", () => {
    const week = ["01 19:54 in", "02 08:14 out", "02 19:54 out", "03 08:01 out", "03 19:54 in", "04 07:59 out"];
    it("reads a clean night with no question", () => expect(read(week, "01")).toEqual({ in: "01 19:54", out: "02 08:14", doubt: undefined }));
    it("puts an arrival marked Out under way out, and asks the head with what the times suggest", () => {
        const r = read(week, "02");
        expect([r.in, r.out]).toEqual([null, "02 19:54"]);
        expect(r.doubt).toContain("By the times it looks like in 02/11 19:54, out 03/11 08:01.");
    });
    it("keeps both shifts when a night ends and a day starts a minute later", () => {
        const scans = ["25 20:01 in", "26 08:00 out", "26 08:01 in", "26 20:04 out"];
        expect(read(scans, "25")).toMatchObject({ in: "25 20:01", out: "26 08:00" });
        expect(read(scans, "26")).toMatchObject({ in: "26 08:01", out: "26 20:04" });
    });
    it("applies to day staff too: In pressed on leaving stays under way in", () => {
        const r = read(["02 09:05 in", "02 18:10 in"], "02", "DAY");
        expect([r.in, r.out]).toEqual(["02 09:05", null]);
        expect(r.doubt).toContain("No Out after the In.");
    });
    it("takes the first way in and the last way out of a day with a break", () => {
        expect(read(["02 09:00 in", "02 13:00 out", "02 14:00 in", "02 18:00 out"], "02", "DAY")).toMatchObject({ in: "02 09:00", out: "02 18:00" });
    });
});
