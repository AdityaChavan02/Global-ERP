import { describe, it, expect } from "vitest";
import { bandOf, SCORE_WEIGHTS } from "../../src/services/performanceScore.service";

describe("performance score", () => {
  it("weights add up to 100", () => {
    expect(Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it("bands follow the published thresholds", () => {
    expect(bandOf(100)).toBe("Excellent");
    expect(bandOf(85)).toBe("Excellent");
    expect(bandOf(84)).toBe("Good");
    expect(bandOf(70)).toBe("Good");
    expect(bandOf(69)).toBe("Needs attention");
    expect(bandOf(55)).toBe("Needs attention");
    expect(bandOf(54)).toBe("Concern");
  });
});
