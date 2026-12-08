import { peopleInScope } from "../utils/headScope";
import { Response } from "express";
import { LeaveType } from "@prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import {
    submitLeaveApplication,
    decideLeaveApplication,
    getLeaveBalances,
    getOrgLeaveOverview,
    getAllLeaveApplicationsForHr,
    remindCurrentApprover,
    LeaveValidationError,
} from "../services/leaveApplication.service";
import prisma from "../prisma/client";

export const getMyLeaveBalances = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const balances = await getLeaveBalances(req.employee.EMPNO);
    return res.status(200).json({ success: true, data: balances });
};

export const getLeaveBalancesForEmployee = async (req: HrmsRequest, res: Response) => {
    const { empNo } = req.params;
    const balances = await getLeaveBalances(empNo as string);
    return res.status(200).json({ success: true, data: balances });
};

// F3.4: the applicant reminds whoever currently holds their pending
// application.
export const remindApprover = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { message } = req.body as { message?: string };
        await remindCurrentApprover(req.params.id as string, req.employee.EMPNO, message);
        return res.status(200).json({ success: true });
    } catch (error) {
        if (error instanceof LeaveValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Error sending leave reminder:", error);
        return res.status(500).json({ success: false, message: "Failed to send reminder." });
    }
};

export const applyForLeave = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { leaveType, startDate, endDate, halfDay, halfDaySession, reason, compOffCreditId } = req.body as {
            leaveType?: string; startDate?: string; endDate?: string; halfDay?: boolean; reason?: string; halfDaySession?: string; compOffCreditId?: string;
        };
        if (!leaveType || !(leaveType in LeaveType) || !startDate || !endDate) {
            return res.status(400).json({ success: false, message: "leaveType, startDate, and endDate are required." });
        }

        const application = await submitLeaveApplication({
            employeeId: req.employee.EMPNO,
            leaveType: leaveType as LeaveType,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            halfDay: !!halfDay,
            halfDaySession: halfDaySession === "SECOND" ? "SECOND" : halfDaySession === "FIRST" ? "FIRST" : null,
            reason,
            compOffCreditId,
        });
        const unpaid = (application as { convertedToUnpaid?: number }).convertedToUnpaid;
        return res.status(201).json({ success: true, data: application, ...(unpaid ? { message: `You do not have enough earned leave, so ${unpaid} day(s) are applied as unpaid leave.` } : {}) });
    } catch (error: any) {
        if (error instanceof LeaveValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Apply for leave error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// HR-only: past-dated regularization entry (5.7 - "restricted to HR-only
// entry, not available to the employee self-service flow").
export const regularizeLeaveForEmployee = async (req: HrmsRequest, res: Response) => {
    try {
        const { empNo } = req.params;
        const { leaveType, startDate, endDate, halfDay, halfDaySession, reason } = req.body as {
            leaveType?: string; startDate?: string; endDate?: string; halfDay?: boolean; reason?: string; halfDaySession?: string;
        };
        if (!leaveType || !(leaveType in LeaveType) || !startDate || !endDate) {
            return res.status(400).json({ success: false, message: "leaveType, startDate, and endDate are required." });
        }
        const application = await submitLeaveApplication({
            employeeId: empNo as string,
            leaveType: leaveType as LeaveType,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            halfDay: !!halfDay,
            halfDaySession: halfDaySession === "SECOND" ? "SECOND" : halfDaySession === "FIRST" ? "FIRST" : null,
            reason,
            allowPastDate: true,
            // HR applies on the person's behalf: the leave is approved and applied at once.
            approvedByHrEmpno: req.employee?.EMPNO ?? req.user?.email ?? "HR",
            createdBy: req.user?.email,
        });
        return res.status(201).json({ success: true, data: application });
    } catch (error: any) {
        if (error instanceof LeaveValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Regularize leave error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const decideLeaveApplicationController = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { decision, reason } = req.body as { decision?: "APPROVED" | "REJECTED"; reason?: string };
        if (decision !== "APPROVED" && decision !== "REJECTED") {
            return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
        }
        // The director and senior management have a login but may have no employee record: their login id stands in.
        const decidingEmpno = req.employee?.EMPNO ?? ((req.user?.role === "DIRECTOR" || req.user?.role === "MANAGEMENT") ? (req.user as any).employee_id : undefined);
        if (!decidingEmpno) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }

        const result = await decideLeaveApplication({
            leaveApplicationId: id as string,
            decidingEmpno,
            // Only an HR login assigned to dept-hr may use the HR approval
            // stage.  Every other caller is evaluated solely as a manager.
            decidingRole: (req.user?.role === "DIRECTOR" || req.user?.role === "MANAGEMENT" ? "DIRECTOR" : isHrDepartmentUser(req) ? "HR" : "EMPLOYEE") as any,
            decision,
            reason,
        });
        return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
        if (error instanceof LeaveValidationError || error?.name === "SelfApprovalError" || error?.name === "NotAuthorizedApproverError") {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Decide leave application error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listMyLeaveApplications = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const applications = await prisma.leaveApplication.findMany({
        where: { employeeId: req.employee.EMPNO },
        orderBy: { appliedAt: "desc" },
    });
    return res.status(200).json({ success: true, data: applications });
};

// Reporting-manager / HR queue: applications where the current stage is
// this person's to act on. Managers see only their own direct reports'
// requests; HR sees everything at the HR stage.
export const listPendingApprovalsForMe = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(200).json({ success: true, data: [] });
    }
    const { listPendingApprovalsForApprover } = await import("../services/approvalWorkflow.service");
    const approvalRequestIds = await listPendingApprovalsForApprover(req.employee.EMPNO, isHrDepartmentUser(req) ? "HR" as any : "EMPLOYEE" as any);
    if (approvalRequestIds.length === 0) {
        return res.status(200).json({ success: true, data: [] });
    }
    const applications = await prisma.leaveApplication.findMany({
        where: { approvalRequestId: { in: approvalRequestIds } },
        orderBy: { appliedAt: "asc" },
    });
    return res.status(200).json({ success: true, data: applications });
};

// HR-only org-wide leave report (spec 5.7.6): browse/report view of
// every active employee's balance and leave status, distinct from the
// approval queue below (action-oriented) and from an employee's own leave.
export const getOrgLeaveOverviewController = async (req: HrmsRequest, res: Response) => {
    const mine = await peopleInScope(req, "leave");
    const overview = (await getOrgLeaveOverview()).filter((r) => !mine || mine.has(r.empNo));
    return res.status(200).json({ success: true, data: overview });
};

// F4: HR-only searchable/filterable table of every leave application
// org-wide (see getAllLeaveApplicationsForHr for why this differs from
// the overview and the approval queue above).
export const getAllLeaveApplications = async (req: HrmsRequest, res: Response) => {
    const mine = await peopleInScope(req, "leave");
    const applications = (await getAllLeaveApplicationsForHr()).filter((a) => !mine || mine.has(a.empNo));
    return res.status(200).json({ success: true, data: applications });
};

// Unified queue across every approval-engine-driven entity type (leave AND
// comp-off work requests) - see listPendingApprovalItemsForApprover for why
// listPendingApprovalsForMe above isn't sufficient on its own.
export const listPendingApprovalQueue = async (req: HrmsRequest, res: Response) => {
    const approverId = req.employee?.EMPNO ?? ((req.user?.role === "DIRECTOR" || req.user?.role === "MANAGEMENT") ? (req.user as any).employee_id : undefined);
    if (!approverId) {
        return res.status(200).json({ success: true, data: [] });
    }
    const { listPendingApprovalItemsForApprover } = await import("../services/approvalWorkflow.service");
    const items = await listPendingApprovalItemsForApprover(approverId, isHrDepartmentUser(req) ? "HR" as any : "EMPLOYEE" as any);
    return res.status(200).json({ success: true, data: items });
};
