import { requireArea, requireAnyArea } from "../utils/areaAccess";
import { alertRuleChange, rulesOwnerOnly } from "../services/rulesOwner";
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
 * contractors). ADMIN/DIRECTOR only - this is company-wide configuration,
 * not a day-to-day HR task, and a mis-set week-off day or shift window
 * affects every employee's attendance calc at once.
 */
const router = Router();
// A change here changes the rules for everyone: one person makes it, and senior management is told.
const tellSeniors = (req: any, res: any, next: any) => {
  if (req.method !== "GET") res.on("finish", () => { if (res.statusCode < 300) void alertRuleChange(req.user?.employee_id, "changed Company Settings"); });
  next();
};
const guard = [authMiddleware, requireAuth, loadEmployeeContext, requireArea("company_settings"), rulesOwnerOnly, tellSeniors];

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

const hrGuard = [authMiddleware, requireAuth, loadEmployeeContext, requireAnyArea("contractors", "company_settings")];
router.get("/company-settings/contractors", ...hrGuard, listContractors);
router.post("/company-settings/contractors", ...hrGuard, createContractor);
router.patch("/company-settings/contractors/:id", ...hrGuard, updateContractor);
router.delete("/company-settings/contractors/:id", ...hrGuard, deleteContractor);
router.get("/company-settings/contractors/:id/billing-summary", ...hrGuard, getContractorBillingSummary);

export default router;
