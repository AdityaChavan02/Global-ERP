import { describe, expect, it } from "vitest";
import { readByTimes as shiftPunches } from "../../src/utils/punchPairing";

/** "02 19:54 out" -> a scan on 2 November, India time, with the key pressed. */
const scan = (text: string) => {
    const [d, hm, key] = text.split(" ");
    return { punchAt: new Date(`2026-11-${d}T${hm}:00+05:30`), dir: key.toUpperCase() as "IN" | "OUT" };
};
const read = (scans: string[], day: string) => {
    const r = shiftPunches(scans.map(scan), `2026-11-${day}`, "AUTO").pairs[0];
    const at = (p: { punchAt: Date } | null | undefined) => (p ? new Date(p.punchAt.getTime() + 19_800_000).toISOString().slice(8, 16).replace("T", " ") : null);
    return [at(r?.inAt), at(r?.outAt)];
};

describe("wrong keys on a night run", () => {
    it("reads an arrival marked Out as the way in", () => {
        const week = ["01 19:54 in", "02 08:14 out", "02 19:54 out", "03 08:01 out", "03 19:54 in", "04 07:59 out"];
        expect(read(week, "02")).toEqual(["02 19:54", "03 08:01"]);
        expect(read(week, "01")).toEqual(["01 19:54", "02 08:14"]);
        expect(read(week, "03")).toEqual(["03 19:54", "04 07:59"]);
    });
    it("starts the night in the evening although a stray morning scan sits on the same day", () => {
        const scans = ["01 08:03 out", "02 08:10 out", "02 19:38 in", "03 08:08 out"];
        expect(read(scans, "02")).toEqual(["02 19:38", "03 08:08"]);
        expect(read(scans, "03")).toEqual([null, null]);
    });
    it("does not turn the morning after a night into a second shift", () => {
        const scans = ["21 20:38 in", "22 07:54 out", "22 08:01 in", "22 20:10 out", "22 20:16 in", "23 07:59 out"];
        expect(read(scans, "21")).toEqual(["21 20:38", "22 07:54"]);
        expect(read(scans, "22")[0]).toBe("22 08:01");
    });
    it("keeps a day run a day run when one key is wrong", () => {
        const scans = ["02 08:36 in", "02 20:14 out", "03 08:08 in", "03 20:26 in", "04 08:23 in", "04 20:01 out"];
        expect(read(scans, "03")).toEqual(["03 08:08", "03 20:26"]);
    });
    it("keeps the night run's pairs when only part of the next days has been read", () => {
        expect(read(["21 20:38 in", "22 07:54 out", "22 08:01 in", "22 20:10 out", "22 20:16 in"], "21")).toEqual(["21 20:38", "22 07:54"]);
        expect(read(["05 19:56 in", "06 07:57 in", "06 20:07 in"], "05")).toEqual(["05 19:56", "06 07:57"]);
    });
    it("allows a day stint an hour and a half after a night ends", () => {
        expect(read(["09 19:49 in", "10 08:06 out", "10 09:36 in", "10 18:34 out"], "10")).toEqual(["10 09:36", "10 18:34"]);
    });
    it("keeps both when a night ends and a day starts a minute later", () => {
        const scans = ["25 20:01 in", "26 08:00 out", "26 08:01 in", "26 20:04 out", "27 07:59 in"];
        expect(read(scans, "25")).toEqual(["25 20:01", "26 08:00"]);
        expect(read(scans, "26")).toEqual(["26 08:01", "26 20:04"]);
    });
});
