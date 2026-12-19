import { describe, it, expect } from "vitest";
import { readByTimes as shiftPunches } from "../../src/utils/punchPairing";

const t = (d: string, hhmm: string) => ({ punchAt: new Date(`${d}T${hhmm}:00+05:30`), id: `${d} ${hhmm}` });
const ids = (xs: any[]) => xs.map((x) => x?.id ?? null);

describe("AUTO (operators): the November pattern with a stray midday scan", () => {
    const punches = [
        t("2026-10-31", "09:43"), t("2026-10-31", "20:24"),
        t("2026-11-01", "09:50"), t("2026-11-01", "13:54"), t("2026-11-01", "20:04"),
        t("2026-11-02", "09:43"), t("2026-11-02", "19:51"),
        t("2026-11-03", "09:48"), t("2026-11-03", "19:30"),
    ];
    it("a stray midday scan does not stretch the day to 24 hours", () => {
        const d = shiftPunches(punches, "2026-11-01", "AUTO");
        expect(d.pairs[0].inAt!.id).toBe("2026-11-01 09:50");
        expect(d.pairs[0].outAt!.id).toBe("2026-11-01 20:04");
    });
    it("later days are not shifted by it", () => {
        const d2 = shiftPunches(punches, "2026-11-02", "AUTO");
        expect([d2.pairs[0].inAt!.id, d2.pairs[0].outAt!.id]).toEqual(["2026-11-02 09:43", "2026-11-02 19:51"]);
        const d3 = shiftPunches(punches, "2026-11-03", "AUTO");
        expect([d3.pairs[0].inAt!.id, d3.pairs[0].outAt!.id]).toEqual(["2026-11-03 09:48", "2026-11-03 19:30"]);
    });
});

describe("AUTO: a real night shift", () => {
    const punches = [t("2026-11-05", "20:02"), t("2026-11-06", "08:05"), t("2026-11-06", "20:01"), t("2026-11-07", "08:03")];
    it("the way out is the next morning and does not count as that morning's way in", () => {
        const d5 = shiftPunches(punches, "2026-11-05", "AUTO");
        expect([d5.pairs[0].inAt!.id, d5.pairs[0].outAt!.id]).toEqual(["2026-11-05 20:02", "2026-11-06 08:05"]);
        const d6 = shiftPunches(punches, "2026-11-06", "AUTO");
        expect([d6.pairs[0].inAt!.id, d6.pairs[0].outAt!.id]).toEqual(["2026-11-06 20:01", "2026-11-07 08:03"]);
    });
});

describe("DOUBLE: 24 hour workers punch twice a day", () => {
    const punches = [
        t("2026-11-10", "08:01"), t("2026-11-10", "20:00"), t("2026-11-10", "20:01"), t("2026-11-11", "08:02"),
        t("2026-11-11", "08:03"), t("2026-11-11", "20:05"),
    ];
    it("a full 24 hour day has both pairs", () => {
        const d = shiftPunches(punches, "2026-11-10", "DOUBLE");
        expect(d.pairs).toHaveLength(2);
        expect(ids([d.pairs[0].inAt, d.pairs[0].outAt])).toEqual(["2026-11-10 08:01", "2026-11-10 20:00"]);
        expect(ids([d.pairs[1].inAt, d.pairs[1].outAt])).toEqual(["2026-11-10 20:01", "2026-11-11 08:02"]);
    });
    it("a day worked 08 to 20 only has one pair", () => {
        const d = shiftPunches(punches, "2026-11-11", "DOUBLE");
        expect(d.pairs).toHaveLength(1);
        expect(d.pairs[0].outAt!.id).toBe("2026-11-11 20:05");
    });
});
