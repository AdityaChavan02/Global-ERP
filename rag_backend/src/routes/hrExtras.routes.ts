import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import * as I from "../controllers/inductionController";
import * as C from "../controllers/idCardPpeController";
import * as A from "../controllers/appraisalController";

// Induction, ID cards, uniform and safety shoes, yearly appraisal. Each handler checks who is calling.
export const inductionRouter = Router();
inductionRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
inductionRouter.get("/", requireArea("induction"), I.listInductions);
inductionRouter.post("/start", requireArea("induction"), I.startInduction);
inductionRouter.get("/template", requireArea("induction", { needAll: true }), I.listTemplate);
inductionRouter.post("/template", requireArea("induction", { needAll: true }), I.saveTemplateItem);
inductionRouter.patch("/template/:id", requireArea("induction", { needAll: true }), I.saveTemplateItem);
inductionRouter.delete("/template/:id", requireArea("induction", { needAll: true }), I.deleteTemplateItem);
inductionRouter.get("/of/:empNo", I.getInduction);
inductionRouter.patch("/tasks/:id", I.tickTask);

export const idCardRouter = Router();
idCardRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
idCardRouter.get("/", requireArea("records", { needAll: true }), C.listIdCards);
idCardRouter.post("/", requireArea("records", { needAll: true }), C.issueIdCard);
idCardRouter.patch("/:id", requireArea("records", { needAll: true }), C.setIdCardStatus);
idCardRouter.get("/:id/pdf", requireArea("records", { needAll: true }), C.idCardPdf);

export const ppeRouter = Router();
ppeRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
ppeRouter.get("/items", requireArea("records"), C.listItems);
ppeRouter.post("/items", requireArea("records", { needAll: true }), C.issueItem);
ppeRouter.patch("/items/:id", requireArea("records", { needAll: true }), C.updateItem);
ppeRouter.post("/remind", requireArea("records", { needAll: true }), C.remindDue);
// HR, a department head, Finance or the director may log non-compliance; the handlers check who is calling.
ppeRouter.get("/compliance", C.listCompliance);
ppeRouter.post("/compliance", C.logNonCompliance);
ppeRouter.get("/compliance/:id/photo", C.compliancePhoto);

ppeRouter.delete("/compliance/:id", requireArea("records"), C.deleteCompliance);

export const appraisalRouter = Router();
appraisalRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
appraisalRouter.get("/cycles", A.listCycles);
appraisalRouter.post("/cycles", requireArea("performance", { needAll: true }), A.openCycle);
appraisalRouter.get("/", A.listAppraisals);
appraisalRouter.get("/history/:empNo", A.history);
appraisalRouter.put("/:id/self", A.submitSelf);
appraisalRouter.post("/:id/skip-self", A.skipSelf);
appraisalRouter.put("/:id/rate", A.rate);
appraisalRouter.put("/:id/decide", A.decide);
