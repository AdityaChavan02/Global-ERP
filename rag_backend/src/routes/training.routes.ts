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
router.get("/skills", T.listSkills);
router.post("/skills", T.createSkill);
router.patch("/skills/:id", T.updateSkill);
router.delete("/skills/:id", T.deleteSkill);
router.get("/trainings", T.listTrainings);
router.post("/trainings", T.createTraining);
router.get("/trainings/:id", T.getTraining);
router.patch("/trainings/:id", T.updateTraining);
router.post("/trainings/:id/assign", T.assignTraining);
router.patch("/assignments/:id", T.updateAssignment);
router.post("/assignments/:id/certificate", T.issueCertificate);
router.post("/remind", T.sendReminders);
router.put("/employee-skills", T.rateSkill);
router.get("/skills-of/:empNo", T.skillsOf);
router.get("/gaps", T.listGaps);
export default router;
