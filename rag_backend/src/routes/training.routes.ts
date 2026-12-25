import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import * as T from "../controllers/trainingController";
import * as M from "../controllers/skillMatrixController";

// Training. HR manages it; every employee can read their own trainings, give feedback and download their certificates.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/mine", T.myTrainings);
router.get("/plan/:empNo", T.trainingPlan);
router.get("/calendar", T.trainingCalendar);
router.get("/requests/mine", T.myTrainingRequests);
router.post("/requests", T.requestTraining);
router.post("/requests/:id/decide", T.decideTrainingRequest);
router.post("/mine/:id/feedback", T.giveFeedback);
router.get("/assignments/:id/certificate", T.certificatePdf);
router.get("/skills", requireArea("training"), T.listSkills);
router.post("/skills", requireArea("training"), T.createSkill);
router.patch("/skills/:id", requireArea("training"), T.updateSkill);
router.delete("/skills/:id", requireArea("training"), T.deleteSkill);
router.get("/trainings", requireArea("training"), T.listTrainings);
router.post("/trainings", requireArea("training"), T.createTraining);
router.get("/trainings/:id", requireArea("training"), T.getTraining);
router.patch("/trainings/:id", requireArea("training"), T.updateTraining);
router.post("/trainings/:id/assign", requireArea("training"), T.assignTraining);
router.patch("/assignments/:id", requireArea("training"), T.updateAssignment);
router.post("/assignments/:id/certificate", requireArea("training"), T.issueCertificate);
router.post("/remind", requireArea("training"), T.sendReminders);
router.put("/employee-skills", requireArea("training"), T.rateSkill);
router.get("/skills-of/:empNo", requireArea("training"), T.skillsOf);
router.get("/gaps", requireArea("training"), T.listGaps);
const released = requireArea("hr_preview");
// The matrix shows everyone, so it needs the module for the whole company.
router.get("/matrix", released, requireArea("training", { needAll: true }), M.skillMatrix);
router.get("/skill-history/:empNo/:skillId", released, requireArea("training", { needAll: true }), M.skillHistory);
router.post("/skills/standard", released, requireArea("training", { needAll: true }), M.loadStandardSkills);
export default router;
