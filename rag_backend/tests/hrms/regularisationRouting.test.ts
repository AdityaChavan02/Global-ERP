import { describe, it, expect, vi, beforeEach } from "vitest";

const state: any = { row: null, managers: new Set<string>(), directors: new Set<string>(), updates: [] as any[], upserts: [] as any[], rec: null };
class SeniorOnlyError extends Error { constructor() { super("Only senior management can decide this."); } }
vi.mock("../../src/services/seniorOnly.service", () => ({
  SeniorOnlyError, askSeniors: vi.fn(async () => undefined), inform: vi.fn(async () => undefined),
  isManagerApplicant: async (e: string) => state.managers.has(e), isDirectorEmpno: async (e: string) => state.directors.has(e), managersAmong: async (l: string[]) => new Set(l.filter((x) => state.managers.has(x))),
}));
vi.mock("../../src/services/notificationActions", () => ({ registerQuickDecider: () => undefined }));
vi.mock("../../src/services/approvalWorkflow.service", () => ({ resolveApproverCandidates: async () => [] }));
vi.mock("../../src/utils/areaAccess", () => ({ usersHolding: async () => [] }));
vi.mock("../../src/services/payrollRefreshQueue", () => ({ markPayrollDirty: vi.fn() }));
vi.mock("../../src/services/biometricAttendance.service", () => ({ reassessRecord: vi.fn(async () => undefined), foldEmployeeDay: vi.fn() }));
vi.mock("../../src/services/attendancePenalty.service", () => ({ recomputePenalties: vi.fn(async () => undefined), monthRangeOf: () => ({}) }));
vi.mock("../../src/services/notification.service", () => ({ NotificationService: { send: vi.fn(async () => undefined) } }));
vi.mock("../../src/services/audit.service", () => ({ AuditService: { logAction: vi.fn(async () => undefined) } }));
vi.mock("../../src/prisma/client", () => {
  const tx = {
    attendanceRegularisation: { update: async (a: any) => { state.updates.push(a.data); return { ...state.row, ...a.data }; } },
    attendanceRecord: { findUnique: async () => state.rec, upsert: async (a: any) => { state.upserts.push(a); } },
  };
  return { default: { ...tx, attendanceRegularisation: { findUnique: async () => state.row, update: tx.attendanceRegularisation.update, findFirst: async () => null, create: async (a: any) => ({ id: "n1", ...a.data }) }, $transaction: async (f: any) => f(tx), employee: { findUnique: async () => ({ name: "X" }) }, user: { findFirst: async () => ({ id: 1 }) } } };
});

const at = (h: number, m = 0) => new Date(2026, 11, 10, h, m);
const row = (o: any = {}) => ({ id: "r1", employeeId: "E1", date: at(0), status: "PENDING", approverEmpno: "HOD1", requestedPunchIn: at(9), requestedPunchOut: at(18), ...o });

beforeEach(() => { state.managers = new Set(); state.directors = new Set(["DIR1"]); state.updates = []; state.upserts = []; state.rec = null; state.row = row(); });

describe("regularisation: who approves", async () => {
  const { decideRegularisation } = await import("../../src/services/attendanceRegularisation.service");
  it("a department head cannot approve: it goes to HR with their reason", async () => {
    await decideRegularisation("r1", { empno: "HOD1", isHr: false, teamEmpnos: ["E1"] }, "APPROVED", "Machine was down");
    expect(state.updates[0].status).toBe("FORWARDED"); expect(state.upserts).toEqual([]);
  });
  it("a department head must give a reason", async () => {
    await expect(decideRegularisation("r1", { empno: "HOD1", isHr: false, teamEmpnos: ["E1"] }, "APPROVED")).rejects.toThrow(/reason/);
  });
  it("a director cannot approve an ordinary employee's request", async () => {
    await expect(decideRegularisation("r1", { empno: "DIR1", isHr: false }, "APPROVED")).rejects.toThrow(/department head or HR/);
  });
  it("HR approves an employee's request and the record is written", async () => {
    await decideRegularisation("r1", { empno: "HR1", isHr: true }, "APPROVED");
    expect(state.updates[0].status).toBe("APPROVED"); expect(state.upserts).toHaveLength(1);
  });
  it("a manager's request: HR and the head are refused, only a director approves", async () => {
    state.managers.add("E1");
    await expect(decideRegularisation("r1", { empno: "HR1", isHr: true }, "APPROVED")).rejects.toThrow(/senior/i);
    await expect(decideRegularisation("r1", { empno: "HOD1", isHr: false, teamEmpnos: ["E1"] }, "APPROVED", "ok")).rejects.toThrow(/senior/i);
    await decideRegularisation("r1", { empno: "DIR1", isHr: false }, "APPROVED");
    expect(state.updates[0].status).toBe("APPROVED");
  });
  it("nobody decides their own request", async () => {
    await expect(decideRegularisation("r1", { empno: "E1", isHr: true }, "APPROVED")).rejects.toThrow(/Someone else/);
  });
});

describe("regularisation: total hours are recalculated", async () => {
  const { decideRegularisation, totalHours } = await import("../../src/services/attendanceRegularisation.service");
  it("totalHours counts both pairs of a double-shift day and ignores a backwards pair", () => {
    expect(totalHours({ punchIn: at(6), punchOut: at(14), punchIn2: at(18), punchOut2: at(22) })).toBe(12);
    expect(totalHours({ punchIn: at(9), punchOut: at(8) })).toBeNull();
  });
  it("approving a new punch-out replaces the stale stored hours", async () => {
    state.rec = { punchIn: at(9), punchOut: at(12), punchIn2: null, punchOut2: null, hoursWorked: 3, source: "device" };
    state.row = row({ requestedPunchIn: null, requestedPunchOut: at(18) });
    await decideRegularisation("r1", { empno: "HR1", isHr: true }, "APPROVED");
    expect(state.upserts[0].update.hoursWorked).toBe(9);
  });
  it("a double-shift person keeps their second pair in the total", async () => {
    state.rec = { punchIn: at(6), punchOut: at(10), punchIn2: at(18), punchOut2: at(22), hoursWorked: 8, source: "device" };
    state.row = row({ requestedPunchIn: null, requestedPunchOut: at(14) });
    await decideRegularisation("r1", { empno: "HR1", isHr: true }, "APPROVED");
    expect(state.upserts[0].update.hoursWorked).toBe(12);
  });
});

describe("regularisation: removing a time", async () => {
  const { decideRegularisation } = await import("../../src/services/attendanceRegularisation.service");
  it("a cleared punch-out is removed from the day, and the hours go with it", async () => {
    state.rec = { punchIn: at(9), punchOut: at(18), punchIn2: null, punchOut2: null, hoursWorked: 9, source: "device" };
    state.row = row({ requestedPunchIn: null, requestedPunchOut: null, clearPunchOut: true });
    await decideRegularisation("r1", { empno: "HR1", isHr: true }, "APPROVED");
    expect(state.upserts[0].update.punchOut).toBeNull(); expect(state.upserts[0].update.hoursWorked).toBeNull();
    expect(state.upserts[0].update.punchIn).toEqual(at(9));
  });
  it("a cleared punch-in is removed too, and the other time is kept", async () => {
    state.rec = { punchIn: at(9), punchOut: at(18), punchIn2: null, punchOut2: null, hoursWorked: 9, source: "device" };
    state.row = row({ requestedPunchIn: null, requestedPunchOut: null, clearPunchIn: true });
    await decideRegularisation("r1", { empno: "HR1", isHr: true }, "APPROVED");
    expect(state.upserts[0].update.punchIn).toBeNull(); expect(state.upserts[0].update.punchOut).toEqual(at(18));
  });
});
