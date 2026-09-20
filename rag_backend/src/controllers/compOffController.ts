import { Response } from "express";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { requestCompOffWork, decideCompOffWorkRequest, listCompOffCredits, CompOffValidationError } from "../services/compOffWork.service";

export const requestMyCompOffWork = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { workDate, reason } = req.body as { workDate?: string; reason?: string };
        if (!workDate) {
            return res.status(400).json({ success: false, message: "workDate is required." });
        }
        const credit = await requestCompOffWork(req.employee.EMPNO, new Date(workDate), reason);
        return res.status(201).json({ success: true, data: credit });
    } catch (error: any) {
        if (error instanceof CompOffValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Request comp-off work error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const decideCompOffWorkController = async (req: HrmsRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { decision, reason } = req.body as { decision?: "APPROVED" | "REJECTED"; reason?: string };
        if (decision !== "APPROVED" && decision !== "REJECTED") {
            return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
        }
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const result = await decideCompOffWorkRequest({
            creditId: id as string,
            decidingEmpno: req.employee.EMPNO,
            decidingRole: (isHrDepartmentUser(req) ? "HR" : "EMPLOYEE") as any,
            decision,
            reason,
        });
        return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
        if (error instanceof CompOffValidationError || error?.name === "SelfApprovalError" || error?.name === "NotAuthorizedApproverError") {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Decide comp-off work error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listMyCompOffCredits = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const credits = await listCompOffCredits(req.employee.EMPNO);
    return res.status(200).json({ success: true, data: credits });
};
