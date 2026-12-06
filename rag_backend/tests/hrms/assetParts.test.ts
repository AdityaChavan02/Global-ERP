import { describe, expect, it } from "vitest";
import { descendants, downtime, readinessGaps, replaceWorthALook, topOf, yearStart } from "../../src/services/assetParts.service";

const tree = [
    { id: "lathe", parentId: null },
    { id: "spindle", parentId: "lathe" },
    { id: "bearing", parentId: "spindle" },
    { id: "other", parentId: null },
];

describe("assets inside assets", () => {
    it("finds everything inside, and the machine a part sits in", () => {
        expect(descendants("lathe", tree).map((x) => x.id).sort()).toEqual(["bearing", "spindle"]);
        expect(descendants("bearing", tree)).toEqual([]);
        expect(topOf(tree[2], new Map(tree.map((x) => [x.id, x]))).id).toBe("lathe");
    });

    it("does not loop on a circle", () => {
        const circle = [{ id: "a", parentId: "b" }, { id: "b", parentId: "a" }];
        expect(descendants("a", circle).map((x) => x.id)).toEqual(["b"]);
    });

    it("names what a critical machine lacks, and nothing for the rest", () => {
        const bare = { spareOnHand: false, leadTimeDays: null, servicePhone: null, serviceContact: null, standby: null };
        expect(readinessGaps({ ...bare, criticality: "A" })).toHaveLength(3);
        expect(readinessGaps({ ...bare, criticality: "A", leadTimeDays: 10, servicePhone: "1", standby: "second lathe" })).toEqual([]);
        expect(readinessGaps({ ...bare, criticality: "B" })).toEqual([]);
    });

    it("counts stopped hours and the days between stops", () => {
        const now = new Date("2026-12-05T12:00:00Z");
        const stop = (at: string, hours: number, stoppedWork = true) => ({ stoppedAt: new Date(at), restoredAt: new Date(Date.parse(at) + hours * 3_600_000), stoppedWork });
        expect(downtime([stop("2026-11-01T00:00:00Z", 4), stop("2026-11-11T00:00:00Z", 6), stop("2026-11-21T00:00:00Z", 9, false), stop("2024-01-01T00:00:00Z", 100)], now))
            .toEqual({ count: 3, hours: 10, daysBetween: 10 });
    });

    it("uses the April financial year and the one-half replacement rule", () => {
        expect(yearStart("2026-12-05")).toBe("2026-04-01");
        expect(yearStart("2027-03-31")).toBe("2026-04-01");
        expect(replaceWorthALook(60_000, 100_000)).toBe(true);
        expect(replaceWorthALook(50_000, 100_000)).toBe(false);
        expect(replaceWorthALook(50_000, null)).toBe(false);
    });
});
