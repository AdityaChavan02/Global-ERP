import { describe, expect, it } from "vitest";
import { replaySigns } from "../../src/services/phonePunch.service";

describe("saved data sent again", () => {
    const earlier = [{ face: 0.314159265, selfie: "/9j/AAA" }, { face: null, selfie: null }];
    it("passes a fresh reading and picture", () => expect(replaySigns(0.31, "/9j/BBB", earlier)).toEqual([]));
    it("catches a repeated reading, a repeated picture and a copied set-up", () => {
        expect(replaySigns(0.314159265, "/9j/BBB", earlier)).toHaveLength(1);
        expect(replaySigns(0.4, "/9j/AAA", earlier)).toHaveLength(1);
        expect(replaySigns(0, "/9j/BBB", [])).toHaveLength(1);
    });
});
