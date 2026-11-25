import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import {
    getOrganizationSettings, updateOrganizationSettings,
    listDepartments, createDepartment, updateDepartment, deleteDepartment,
    listShiftProfiles, createShiftProfile, updateShiftProfile, deleteShiftProfile,
    listShiftAssignments, upsertShiftAssignment, deleteShiftAssignment,
    listContractors, createContractor, updateContractor, deleteContractor, getContractorBillingSummary,
} from "../controllers/companySettingsController";

/**
 * Company Settings: tenant onboarding/configuration (departments, employee
 * code format, work-week/shift defaults, shift profiles, roster, labor
 * contractors). Held through the Company Settings module (and the Contractors
 * module for contractors) - this is company-wide configuration, not a day-to-day
 * HR task, and a mis-set week-off day or shift window affects every employee's
 * attendance calc at once.
 */
const router = Router();
const guard = [authMiddleware, requireAuth, loadEmployeeContext, requireArea("company_settings")];

router.get("/company-settings/organization", ...guard, getOrganizationSettings);
router.patch("/company-settings/organization", ...guard, updateOrganizationSettings);

router.get("/company-settings/departments", ...guard, listDepartments);
router.post("/company-settings/departments", ...guard, createDepartment);
router.patch("/company-settings/departments/:id", ...guard, updateDepartment);
router.delete("/company-settings/departments/:id", ...guard, deleteDepartment);

router.get("/company-settings/shift-profiles", ...guard, listShiftProfiles);
router.post("/company-settings/shift-profiles", ...guard, createShiftProfile);
router.patch("/company-settings/shift-profiles/:id", ...guard, updateShiftProfile);
router.delete("/company-settings/shift-profiles/:id", ...guard, deleteShiftProfile);

router.get("/company-settings/roster", ...guard, listShiftAssignments);
router.post("/company-settings/roster", ...guard, upsertShiftAssignment);
router.delete("/company-settings/roster/:id", ...guard, deleteShiftAssignment);

const hrGuard = [authMiddleware, requireAuth, loadEmployeeContext, requireArea("contractors")];
router.get("/company-settings/contractors", ...hrGuard, listContractors);
router.post("/company-settings/contractors", ...hrGuard, createContractor);
router.patch("/company-settings/contractors/:id", ...hrGuard, updateContractor);
router.delete("/company-settings/contractors/:id", ...hrGuard, deleteContractor);
router.get("/company-settings/contractors/:id/billing-summary", ...hrGuard, getContractorBillingSummary);

export default router;
