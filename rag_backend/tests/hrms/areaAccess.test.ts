import { describe, it, expect } from "vitest";
import { ACCESS_PRESETS, AREAS, cleanGrants } from "../../src/utils/areaAccess";

describe("area access", () => {
  it("keeps only known areas with view or edit", () => {
    // A level on its own means "everyone"; the newer form carries the level and who it covers. "none" takes a module away.
    expect(cleanGrants({ recruitment: "edit", payroll: "delete", nonsense: "view", leave: "view" })).toEqual({
      recruitment: { level: "edit", scope: "ALL" }, leave: { level: "view", scope: "ALL" },
    });
    expect(cleanGrants({ training: { level: "edit", scope: "BELOW" }, grievance: "none" })).toEqual({
      training: { level: "edit", scope: "BELOW" }, grievance: "none",
    });
    expect(cleanGrants(null)).toEqual({});
  });

  it("every preset grant names a real area", () => {
    for (const p of ACCESS_PRESETS) for (const a of Object.keys(p.grants)) expect(AREAS).toContain(a);
  });

  it("the recruitment preset holds exactly recruitment, onboarding and separation", () => {
    const p = ACCESS_PRESETS.find((x) => x.key === "RECRUITMENT_ONBOARDING_SEPARATION")!;
    expect(Object.keys(p.grants).sort()).toEqual(["onboarding", "recruitment", "separation"]);
    expect(Object.values(p.grants).every((v) => v === "edit")).toBe(true);
  });
});
