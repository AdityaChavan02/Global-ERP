import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import express from "express";
import request from "supertest";

const mail: string[] = [];
vi.mock("../../src/services/mailService", () => ({ sendEmail: async (m: any) => { mail.push(m.html); return true; } }));
vi.mock("../../src/services/pushService", () => ({ pushTo: async () => undefined }));
vi.mock("../../src/services/approvalWorkflow.service", () => ({ resolveApproverCandidates: async () => ["ZZHOD"], findDirectors: async () => ["ZZDIR"] }));
vi.mock("../../src/utils/areaAccess", async (orig) => ({ ...(await orig<any>()), usersHolding: async () => [{ employee_id: "ZZHR" }] }));
vi.mock("../../src/services/payrollRefreshQueue", () => ({ markPayrollDirty: vi.fn() }));

import prisma from "../../src/prisma/client";
import { createArrearRequest, decideArrearRequest, listArrearRequests } from "../../src/services/arrearRequest.service";
import { buildMonthlyRegister } from "../../src/services/attendanceRegister.service";
import { arrearDaysFor } from "../../src/utils/weeklyOffWork";
import { classifyOfficeMonth } from "../../src/utils/attendancePenaltyRules";
import { syncLeaveBalancesFromLedger } from "../../src/services/payrollLedger.service";
import pinRoutes from "../../src/routes/pin.routes";

const WHO = "ZZEMP";
const told = async (to: string) => (await prisma.notification.findMany({ where: { recipientEmployeeId: to }, orderBy: { createdAt: "asc" } })).map((n) => n.type);
const day = async () => (await buildMonthlyRegister({ year: 2026, month: 12 } as never)).rows.find((r: any) => r.empNo === WHO)!.cells[23] as any;

async function clean() {
    await prisma.$executeRawUnsafe(`delete from hr_arrear_requests where employee_id like 'ZZ%'`);
    await prisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: "ZZ" } } });
    const u = await prisma.user.findMany({ where: { employee_id: WHO }, select: { id: true } });
    for (const { id } of u) {
        await prisma.$executeRaw`delete from user_pins where user_id = ${id}`;
        await prisma.$executeRaw`delete from login_mobiles where user_id = ${id}`;
        await prisma.accountAccessEvent.deleteMany({ where: { userId: id } });
    }
    await prisma.user.deleteMany({ where: { employee_id: WHO } });
    await prisma.leaveApplication.deleteMany({ where: { employeeId: WHO } });
    await prisma.leaveBalance.deleteMany({ where: { employeeId: WHO } });
    await prisma.employee.deleteMany({ where: { EMPNO: WHO } });
}

beforeAll(async () => {
    await clean();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-25T06:00:00Z"));
    await prisma.employee.create({ data: { EMPNO: WHO, name: "Zed Test", department: "Lab", presentEmail: "zed@example.org" } as never });
});
afterAll(async () => { vi.useRealTimers(); await clean(); });

describe("weekly-off arrear", () => {
    it("3 hours is half, 6 hours is full, less is nothing", () => {
        expect([arrearDaysFor("10:00", "12:59").days, arrearDaysFor("10:00", "13:00").days, arrearDaysFor("10:00", "16:00").days]).toEqual([0, 0.5, 1]);
    });
    it("nobody is late on a weekly off", () => {
        const at = new Date("2026-12-24T14:00:00+05:30");
        const r = classifyOfficeMonth([{ key: "2026-12-24", punchIn: at, punchOut: at, hoursWorked: 1, isWeeklyOff: true, excluded: false } as never], { lateCutoffMinutes: 600, nightShiftFromMinutes: 1080, graceEndMinutes: 570, minFullHours: 8, freeMinorLateDays: 2 } as never);
        expect(r.get("2026-12-24")!.penalty).toBe("NONE");
    });
    it("head, then Finance & HR; counts only after Finance; rejected can be edited and approved", async () => {
        const r = await createArrearRequest(WHO, { workDate: "2026-12-24", timeIn: "10:00", timeOut: "17:00", reason: "Urgent job" });
        expect(r.status).toBe("PENDING_HEAD");
        expect(await told("ZZHOD")).toContain("arrear_head");
        expect((await day()).code).toBe("WO");

        await expect(decideArrearRequest(r.id, WHO, { decision: "APPROVED" })).rejects.toThrow();
        expect((await decideArrearRequest(r.id, "ZZHOD", { decision: "APPROVED" })).status).toBe("PENDING_HR");
        expect(await told("ZZHR")).toContain("arrear_hr");
        expect(await told("ZZDIR")).toContain("approval_update");
        expect((await day()).code).toBe("WO");
        await expect(decideArrearRequest(r.id, "ZZHOD", { decision: "APPROVED" })).rejects.toThrow();

        await decideArrearRequest(r.id, "ZZHR", { decision: "REJECTED", remark: "Times look wrong" });
        expect((await told(WHO)).length).toBe(2);
        expect((await day()).code).toBe("WO");

        const fixed = await decideArrearRequest(r.id, "ZZHR", { decision: "APPROVED", timeIn: "10:00", timeOut: "14:00" });
        expect([fixed.status, fixed.days]).toEqual(["APPROVED", 0.5]);
        const cell = await day();
        expect([cell.code, cell.arrearCredit]).toEqual(["HA", 0.5]);
        expect((await listArrearRequests()).some((x) => x.id === r.id)).toBe(true);
    });
});

describe("leave balance sync", () => {
    it("keeps approved leave that is still to come deducted", async () => {
        await prisma.leaveBalance.create({ data: { employeeId: WHO, leaveType: "CL", accrued: 0, carriedForward: 5 } });
        const used = async () => { await syncLeaveBalancesFromLedger(new Date(), true, [WHO]); return (await prisma.leaveBalance.findFirst({ where: { employeeId: WHO, leaveType: "CL" } }))!.used; };
        const before = await used(); // already takes the days this person was absent
        await prisma.leaveApplication.create({ data: { employeeId: WHO, leaveType: "CL", startDate: new Date("2027-01-04"), endDate: new Date("2027-01-05"), status: "APPROVED" } });
        expect(await used()).toBe(before + 2);
    });
});

describe("forgot PIN", () => {
    it("emails a one-time code, tells HR, and sets the new PIN once", async () => {
        const user = await prisma.user.create({ data: { employee_id: WHO, username: "zed", email: "zed@example.org", password_hash: "x" } });
        await prisma.$executeRaw`insert into login_mobiles (user_id, mobile) values (${user.id}, '9000000001')`;
        const app = express().use(express.json(), pinRoutes);
        await request(app).post("/pin/forgot").send({ mobile: "9000000001" }).expect(200);
        const code = /(\d{6})<\/b>/.exec(mail.at(-1)!)![1];
        expect(await told("ZZHR")).toContain("pin_reset_requested");
        await request(app).post("/pin/forgot/reset").send({ mobile: "9000000001", code: code === "000000" ? "111111" : "000000", pin: "583914" }).expect(400);
        await request(app).post("/pin/forgot/reset").send({ mobile: "9000000001", code, pin: "583914" }).expect(200);
        await request(app).post("/pin/forgot/reset").send({ mobile: "9000000001", code, pin: "583915" }).expect(400);
    });
});
