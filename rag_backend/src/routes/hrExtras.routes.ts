import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import * as I from "../controllers/inductionController";
import * as C from "../controllers/idCardPpeController";
import * as A from "../controllers/appraisalController";

// Induction, ID cards, uniform and safety shoes, yearly appraisal. Each handler checks who is calling.
export const inductionRouter = Router();
inductionRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
inductionRouter.get("/", I.listInductions);
inductionRouter.post("/start", I.startInduction);
inductionRouter.get("/template", I.listTemplate);
inductionRouter.post("/template", I.saveTemplateItem);
inductionRouter.patch("/template/:id", I.saveTemplateItem);
inductionRouter.delete("/template/:id", I.deleteTemplateItem);
inductionRouter.get("/of/:empNo", I.getInduction);
inductionRouter.patch("/tasks/:id", I.tickTask);

export const idCardRouter = Router();
idCardRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
idCardRouter.get("/", C.listIdCards);
idCardRouter.post("/", C.issueIdCard);
idCardRouter.patch("/:id", C.setIdCardStatus);
idCardRouter.get("/:id/pdf", C.idCardPdf);

export const ppeRouter = Router();
ppeRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
ppeRouter.get("/items", C.listItems);
ppeRouter.post("/items", C.issueItem);
ppeRouter.patch("/items/:id", C.updateItem);
ppeRouter.post("/remind", C.remindDue);
ppeRouter.get("/compliance", C.listCompliance);
ppeRouter.post("/compliance", C.logNonCompliance);
ppeRouter.delete("/compliance/:id", C.deleteCompliance);

export const appraisalRouter = Router();
appraisalRouter.use(authMiddleware, requireAuth, loadEmployeeContext);
appraisalRouter.get("/cycles", A.listCycles);
appraisalRouter.post("/cycles", A.openCycle);
appraisalRouter.get("/", A.listAppraisals);
appraisalRouter.get("/history/:empNo", A.history);
appraisalRouter.put("/:id/self", A.submitSelf);
appraisalRouter.post("/:id/skip-self", A.skipSelf);
appraisalRouter.put("/:id/rate", A.rate);
appraisalRouter.put("/:id/decide", A.decide);
