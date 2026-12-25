import { Response } from "express";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { addPost, categories, checkPost, DsiEditError, editPost, listPosts, summary } from "../services/dsi.service";
import { featureOn } from "../services/features.service";
import { mayConfigure } from "../services/rulesOwner";
import { AuditService } from "../services/audit.service";

const off = (res: Response) => res.status(404).json({ success: false, message: "DSI is not switched on." });
const SENIOR = ["MANAGEMENT", "SENIOR_MANAGER", "DIRECTOR", "ADMIN", "HR"];
const canSeeSummary = async (req: HrmsRequest) => isHrDepartmentUser(req) || SENIOR.includes(String(req.user?.role)) || (await mayConfigure(req));

export const getDsi = async (req: HrmsRequest, res: Response) => {
    if (!(await featureOn("dsi"))) return off(res);
    const q = req.query;
    const data = await listPosts({ empNo: q.mine === "1" ? req.user?.employee_id ?? undefined : q.empNo ? String(q.empNo) : undefined, before: q.before ? String(q.before) : undefined, limit: Number(q.limit) || 12, slim: q.slim === "1", id: q.id ? String(q.id) : undefined, viewer: req.user?.employee_id ?? undefined });
    return res.status(200).json({ success: true, data, canSeeSummary: await canSeeSummary(req), categories: await categories() });
};

export const postDsi = async (req: HrmsRequest, res: Response) => {
    if (!(await featureOn("dsi"))) return off(res);
    const me = req.user?.employee_id ?? req.employee?.EMPNO;
    if (!me) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    const problem = checkPost(req.body ?? {});
    if (problem) return res.status(400).json({ success: false, message: problem });
    const post = await addPost(me, req.body);
    await AuditService.logAction({ userId: req.user?.id, action: "Posted a DSI", moduleName: "HRMS.DSI", targetEmpno: me, newValue: { id: post.id, title: post.title } });
    return res.status(201).json({ success: true, data: post });
};

export const putDsi = async (req: HrmsRequest, res: Response) => {
    if (!(await featureOn("dsi"))) return off(res);
    const me = req.user?.employee_id ?? req.employee?.EMPNO;
    if (!me) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    const problem = checkPost(req.body ?? {});
    if (problem) return res.status(400).json({ success: false, message: problem });
    try {
        const post = await editPost(String(req.params.id), me, req.body);
        await AuditService.logAction({ userId: req.user?.id, action: "Edited a DSI", moduleName: "HRMS.DSI", targetEmpno: me, newValue: { id: post.id, title: post.title } });
        return res.status(200).json({ success: true, data: post });
    } catch (e) {
        if (e instanceof DsiEditError) return res.status(400).json({ success: false, message: e.message });
        throw e;
    }
};

export const getDsiSummary = async (req: HrmsRequest, res: Response) => {
    if (!(await featureOn("dsi"))) return off(res);
    if (!(await canSeeSummary(req))) return res.status(403).json({ success: false, message: "This is for HR, management and admins." });
    return res.status(200).json({ success: true, data: await summary() });
};
