import { Router, Response } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, HrmsRequest } from "../middleware/rbac";
import { ArrearRequestError, createArrearRequest, decideArrearRequest, financeAndHr, listArrearRequests, unclaimedDays } from "../services/arrearRequest.service";

const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
const me = (req: HrmsRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const run = (f: (req: HrmsRequest, res: Response) => Promise<unknown>) => async (req: HrmsRequest, res: Response) => {
    try {
        if (!me(req)) return res.status(403).json({ success: false, message: "Only employees can use this." });
        await f(req, res);
    } catch (e) {
        if (e instanceof ArrearRequestError) return res.status(400).json({ success: false, message: e.message });
        console.error("[arrear-requests]", e);
        return res.status(500).json({ success: false, message: "We couldn't do that just now. Please try again." });
    }
};

router.get("/mine", run(async (req, res) => res.json({ success: true, data: await listArrearRequests({ empno: me(req) }), unclaimed: await unclaimedDays(me(req)) })));
router.post("/", run(async (req, res) => res.status(201).json({ success: true, request: await createArrearRequest(me(req), req.body ?? {}) })));
router.get("/", run(async (req, res) => {
    if (!(await financeAndHr()).includes(me(req))) return res.status(403).json({ success: false, message: "Only Finance & HR see every request." });
    return res.json({ success: true, data: await listArrearRequests() });
}));
router.post("/:id/decide", run(async (req, res) => {
    const decision = String(req.body?.decision ?? "").toUpperCase();
    if (decision !== "APPROVED" && decision !== "REJECTED") return res.status(400).json({ success: false, message: "Choose approve or reject." });
    return res.json({ success: true, request: await decideArrearRequest(String(req.params.id), me(req), { decision, remark: req.body?.remark, timeIn: req.body?.timeIn, timeOut: req.body?.timeOut }) });
}));
export default router;
