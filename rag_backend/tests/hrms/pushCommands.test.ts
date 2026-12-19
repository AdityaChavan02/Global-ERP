import { describe, it, expect, vi } from "vitest";
vi.mock("../../src/prisma/client", () => ({ default: {} }));
vi.mock("../../src/services/audit.service", () => ({ AuditService: { logAction: vi.fn() } }));
import { pushLine, pushId } from "../../src/services/deviceCommands.service";

const id = "3f2a9c1e-0000-4000-8000-000000000000";
describe("terminal push commands", () => {
  it("numbers a command with the first 7 hex digits of its id", () => {
    expect(pushId(id)).toBe(parseInt("3f2a9c1", 16));
    expect(pushId(id)).toBeLessThan(2 ** 31);
  });
  it("deletes a person by code", () => {
    expect(pushLine({ id, kind: "DELETE", user_code: "208", name: "x", value: null }, null)).toBe(`C:${pushId(id)}:DATA DELETE USERINFO PIN=208`);
  });
  it("adds a person with tab-separated fields and keeps known privilege and card on a rename", () => {
    const l = pushLine({ id, kind: "RENAME", user_code: "7", name: "Kundan", value: null }, { name: "Old", privilege: "14", cardNo: "99" })!;
    expect(l).toContain("DATA UPDATE USERINFO PIN=7\tName=Kundan\tPri=14\tPasswd=\tCard=99\t");
  });
  it("leaves the clock to the agent", () => {
    expect(pushLine({ id, kind: "SET_CLOCK", user_code: "0", name: "c", value: null }, null)).toBeNull();
  });
});
