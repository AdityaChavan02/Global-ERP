import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import * as T from "../controllers/trainingController";

// Training. HR manages it; every employee can read their own trainings, give feedback and download their certificates.
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);
router.get("/mine", T.myTrainings);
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
export default router;
