import { describe, it, expect, vi, beforeEach } from "vitest";

const s: any = { emp: null, saved: null, informed: [] as any[] };
vi.mock("../../src/prisma/client", () => ({ default: { employee: { findUnique: async () => s.emp, update: async (a: any) => { s.saved = a.data; } } } }));
vi.mock("../../src/services/audit.service", () => ({ AuditService: { logAction: vi.fn(async () => undefined) } }));
vi.mock("../../src/services/seniorOnly.service", () => ({ inform: async (area: string, n: any, not: string[]) => { s.informed.push({ area, n, not }); } }));

const res = () => { const r: any = { code: 200 }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async (user: any, empNo: string, body: any) => { const { updateMyDetails } = await import("../../src/controllers/selfProfileController"); const r = res(); await updateMyDetails({ user, params: { empNo }, body } as any, r); return r; };
beforeEach(() => { s.emp = { EMPNO: "E1", name: "Asha Patil", maritalStatus: "Single", presentMobile: "9999999999", emergencyContactPerson: "Old" }; s.saved = null; s.informed = []; });

describe("employee edits their own details", () => {
  it("cannot change someone else's", async () => {
    const r = await call({ id: 1, employee_id: "E2" }, "E1", { maritalStatus: "Married" });
    expect(r.code).toBe(403); expect(s.saved).toBeNull();
  });
  it("saves allowed fields, ignores phone, bank and pay, and tells HR what changed (not the values)", async () => {
    const r = await call({ id: 1, employee_id: "E1" }, "E1", { maritalStatus: "Married", emergencyContactPerson: "Ravi", presentMobile: "1111111111", bankAccountNumber: "123", ctcPA: "9" });
    expect(r.body.success).toBe(true);
    expect(s.saved).toEqual({ maritalStatus: "Married", emergencyContactPerson: "Ravi" });
    expect(s.informed).toHaveLength(1);
    expect(s.informed[0].area).toBe("employees"); expect(s.informed[0].not).toEqual(["E1"]);
    expect(s.informed[0].n.body).toContain("Marital status"); expect(s.informed[0].n.body).toContain("Emergency contact");
    expect(s.informed[0].n.body).not.toMatch(/Ravi|Married/);
  });
  it("a save that changes nothing sends no notification", async () => {
    const r = await call({ id: 1, employee_id: "E1" }, "E1", { maritalStatus: "Single" });
    expect(r.body.changed).toEqual([]); expect(s.informed).toEqual([]); expect(s.saved).toBeNull();
  });
});
