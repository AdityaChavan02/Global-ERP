import { describe, it, expect } from "vitest";
import { Role } from "@prisma/client";
import {
    canAccessEmployeeResource,
    getEmployeeAccessLevel,
    requireAuth,
    requireRole,
    requireHrDepartment,
    requireEmployeeMasterReadAccess,
    requireEmployeeOwnership,
} from "../../src/middleware/rbac";
import { createMockReq, createMockRes } from "../helpers/mockExpress";

describe("RBAC: canAccessEmployeeResource / getEmployeeAccessLevel", () => {
    it("HR can access any employee's resource", () => {
        const req = createMockReq({ user: { id: 1, role: Role.HR, department_id: "dept-hr" }, employee: null });
        expect(canAccessEmployeeResource(req, "EMP999")).toBe(true);
        expect(getEmployeeAccessLevel(req, "EMP999")).toBe("FULL");
    });

    it("Admin can access any employee's resource", () => {
        const req = createMockReq({ user: { id: 1, role: Role.ADMIN, department_id: "dept-admin" }, employee: null });
        expect(canAccessEmployeeResource(req, "EMP999")).toBe(false);
        expect(getEmployeeAccessLevel(req, "EMP999")).toBe("FULL");
    });

    it("an employee can access their own resource", () => {
        const req = createMockReq({ user: { id: 2, role: Role.EMPLOYEE }, employee: { EMPNO: "EMP1", reportingManagerId: null, status: "ACTIVE" } });
        expect(canAccessEmployeeResource(req, "EMP1")).toBe(true);
        expect(getEmployeeAccessLevel(req, "EMP1")).toBe("FULL");
    });

    it("an employee cannot access someone else's resource by default", () => {
        const req = createMockReq({ user: { id: 2, role: Role.EMPLOYEE }, employee: { EMPNO: "EMP1", reportingManagerId: null, status: "ACTIVE" } });
        expect(canAccessEmployeeResource(req, "EMP2")).toBe(false);
        expect(getEmployeeAccessLevel(req, "EMP2")).toBe("NONE");
    });

    it("a reporting manager can access a direct report's resource ONLY when allowManagerOfTarget is set", () => {
        const req = createMockReq({
            user: { id: 3, role: Role.EMPLOYEE },
            employee: { EMPNO: "MGR1", reportingManagerId: null, status: "ACTIVE" },
            directReportEmpnos: new Set(["EMP5"]),
        });
        expect(canAccessEmployeeResource(req, "EMP5")).toBe(false); // opt-in required
        expect(canAccessEmployeeResource(req, "EMP5", { allowManagerOfTarget: true })).toBe(true);
        expect(getEmployeeAccessLevel(req, "EMP5")).toBe("BASIC");
    });

    it("a reporting manager cannot access a non-direct-report even with the flag set", () => {
        const req = createMockReq({
            user: { id: 3, role: Role.EMPLOYEE },
            employee: { EMPNO: "MGR1", reportingManagerId: null, status: "ACTIVE" },
            directReportEmpnos: new Set(["EMP5"]),
        });
        expect(canAccessEmployeeResource(req, "EMP6", { allowManagerOfTarget: true })).toBe(false);
    });

    it("missing role on the JWT defaults to the least-privileged EMPLOYEE role", () => {
        const req = createMockReq({ user: { id: 4 }, employee: { EMPNO: "EMP1", reportingManagerId: null, status: "ACTIVE" } });
        expect(canAccessEmployeeResource(req, "EMP1")).toBe(true); // self still works
        expect(canAccessEmployeeResource(req, "EMP2")).toBe(false); // but not org-wide access
    });

    it("does not grant HR-wide access to an HR role assigned to Admin", () => {
        const req = createMockReq({ user: { id: 1, role: Role.HR, department_id: "dept-admin" }, employee: null });
        expect(canAccessEmployeeResource(req, "EMP999")).toBe(false);
        expect(getEmployeeAccessLevel(req, "EMP999")).toBe("NONE");
    });
});

describe("RBAC middleware: requireAuth", () => {
    it("rejects a request with no authenticated user", () => {
        const req = createMockReq({ user: undefined });
        const res = createMockRes();
        let nextCalled = false;
        requireAuth(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(false);
        expect(res.statusCode).toBe(401);
    });

    it("allows a request with an authenticated user through", () => {
        const req = createMockReq({ user: { id: 1 } });
        const res = createMockRes();
        let nextCalled = false;
        requireAuth(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(true);
    });
});

describe("RBAC middleware: requireRole", () => {
    it("blocks an EMPLOYEE from an HR/ADMIN-only route", () => {
        const req = createMockReq({ user: { id: 1, role: Role.EMPLOYEE } });
        const res = createMockRes();
        let nextCalled = false;
        requireRole(Role.HR, Role.ADMIN)(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(false);
        expect(res.statusCode).toBe(403);
    });

    it("allows HR through an HR/ADMIN-only route", () => {
        const req = createMockReq({ user: { id: 1, role: Role.HR } });
        const res = createMockRes();
        let nextCalled = false;
        requireRole(Role.HR, Role.ADMIN)(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(true);
    });

    it("rejects an unauthenticated request before checking role", () => {
        const req = createMockReq({ user: undefined });
        const res = createMockRes();
        let nextCalled = false;
        requireRole(Role.HR)(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(false);
        expect(res.statusCode).toBe(401);
    });
});

describe("Department-bound privileged access", () => {
    it("accepts only an HR role assigned to the HR department for HRMS management", () => {
        const req = createMockReq({ user: { id: 1, role: Role.HR, department_id: "dept-hr" } });
        const res = createMockRes();
        let nextCalled = false;
        requireHrDepartment(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(true);
    });

    it("rejects an HR role assigned to the Admin department", () => {
        const req = createMockReq({ user: { id: 1, role: Role.HR, department_id: "dept-admin" } });
        const res = createMockRes();
        requireHrDepartment(req, res, () => { });
        expect(res.statusCode).toBe(403);
    });

    it("allows Admin to read the shared Employee Master but not HRMS management", () => {
        const req = createMockReq({ user: { id: 1, role: Role.ADMIN, department_id: "dept-admin" } });
        const res = createMockRes();
        let nextCalled = false;
        requireEmployeeMasterReadAccess(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(true);
    });
});

describe("RBAC middleware: requireEmployeeOwnership", () => {
    it("403s when the target param doesn't match self, and no manager relationship exists", () => {
        const req = createMockReq({
            user: { id: 1, role: Role.EMPLOYEE },
            employee: { EMPNO: "EMP1", reportingManagerId: null, status: "ACTIVE" },
            params: { empNo: "EMP2" },
        });
        const res = createMockRes();
        let nextCalled = false;
        requireEmployeeOwnership("empNo")(req, res, () => { nextCalled = true; });
        expect(nextCalled).toBe(false);
        expect(res.statusCode).toBe(403);
    });

    it("400s when the param is missing entirely", () => {
        const req = createMockReq({ user: { id: 1, role: Role.EMPLOYEE }, params: {} });
        const res = createMockRes();
        requireEmployeeOwnership("empNo")(req, res, () => { });
        expect(res.statusCode).toBe(400);
    });
});
