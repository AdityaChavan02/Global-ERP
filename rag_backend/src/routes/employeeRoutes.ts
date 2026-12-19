import { buildMasterWorkbook, buildPack } from "../services/employeeExport.service";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";
import { updateMyDetails } from "../controllers/selfProfileController";
import { inform } from "../services/seniorOnly.service";
import { listPolicyDocs, addPolicyDoc, deletePolicyDoc } from "../services/medicalFamily.service";
import { listMembers, createMember, updateMember, deleteMember, addDocument, deleteDocument, FamilyError } from "../services/medicalFamily.service";
import { Router } from "express";
import {
  getOnboardingSubmissions,
  getOnboardingSubmissionById,
  approveOnboarding,
  getEmployees,
  getDesignations,
  getEmployeeStats,
  getEmployeeByEmpNo,
  updateEmployee,
  deleteEmployee,
  exportEmployeesCsv,
  revealEmployeePiiField,
} from "../controllers/employeeController";
import {
  createSalaryStructureForEmployee,
  getSalaryStructureForEmployee,
} from "../controllers/salaryStructureController";
import { importEmployees } from "../controllers/employeeImportController";
import { createEmployeeManually, getNextEmployeeNumber, getEmployeeFilterOptions } from "../controllers/employeeCreateController";
import { giveLogin, removeLogin } from "../controllers/employeeLoginController";
import { sendLoginDetailsHandler } from "../controllers/accountAccessController";
import { authMiddleware } from "../middleware/authMiddleware";
import {
  requireAuth,
  requireHrDepartment,
  requireEmployeeMasterListAccess,
  loadEmployeeContext,


} from "../middleware/rbac";
import { createRateLimiter } from "../middleware/rateLimit";
import { requireArea, ownerOrPayroll, selfOrArea, areaLevelFor, takenAway, subordinatesOf } from "../utils/areaAccess";
import { canAccessEmployeeResource, isAdminDepartmentUser } from "../middleware/rbac";
import { hideMoneyFromNonPayroll } from "../middleware/moneyVisibility";
import { isHeadOf } from "../utils/headScope";

import { seesPrivateDetails } from "../utils/profileVisibility";
import { isHrDepartmentUser } from "../middleware/rbac";
import prisma from "../prisma/client";
import { AuditService } from "../services/audit.service";

const router = Router();

const revealPiiRateLimit = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: "Too many PII reveal attempts. Please wait before trying again.",
});

// Onboarding: candidates submit through /forms/onboarding/submit. The older open endpoint here was unused by the app
// and let anyone who knew a candidate's email overwrite their draft, so it is gone.
router.get("/onboarding/submissions", authMiddleware, requireAuth, requireArea("onboarding"), getOnboardingSubmissions);
// NOTE: kept open (authMiddleware only, no ownership check) so an
// unauthenticated candidate can resume their own draft mid-onboarding.
// This is a known scoping gap (any submission ID is guessable/enumerable)
// tracked for Section 5.4 (Onboarding Forms), which will replace this with
// a proper per-submission resume token rather than a bare sequential/uuid ID.
router.get("/onboarding/submission/:id", authMiddleware, requireAuth, requireArea("onboarding"), getOnboardingSubmissionById);

// Employee Master is shared: Admin can read every row; HR manages it.
router.post("/employee/approve", authMiddleware, requireAuth, requireArea("onboarding"), approveOnboarding);
// The signed-in person and the people below them: the ones "Edit team" lets them change.
router.get("/employees/my-team", authMiddleware, requireAuth, async (req: any, res: any, next: any) => {
  try {
    const me = req.user?.employee_id ?? req.user?.empno ?? "";
    res.json({ success: true, empNos: me ? [me, ...(await subordinatesOf(me))] : [] });
  } catch (e) { next(e); }
});
router.post("/employees/import", authMiddleware, requireAuth, requireArea("employees"), importEmployees);
router.get("/employees", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterListAccess, hideMoneyFromNonPayroll, getEmployees);
router.post("/employees", authMiddleware, requireAuth, requireArea("employees"), createEmployeeManually);
router.get("/employees/next-empno", authMiddleware, requireAuth, requireArea("employees"), getNextEmployeeNumber);
router.get("/employees/filter-options", authMiddleware, requireAuth, loadEmployeeContext, requireEmployeeMasterListAccess, getEmployeeFilterOptions);
router.get("/employees/stats", authMiddleware, requireAuth, requireArea("employees"), getEmployeeStats);
router.get("/employees/designations", authMiddleware, requireAuth, requireArea("employees"), getDesignations);
// The export holds every column, so only those who may see private details can take it.
router.get("/employees/export.csv", authMiddleware, requireAuth, requireArea("employees"), async (req: any, res: any, next: any) => {
  if (await seesPrivateDetails(req)) return next();
  return res.status(403).json({ success: false, message: "The full employee export is for HR, Finance and senior management." });
}, exportEmployeesCsv);

// Full downloads (the three-dot menu on Employee Master): same gate as the CSV, and each one is logged.
const fullDownload = (kind: "xlsx" | "zip") => [authMiddleware, requireAuth, requireArea("employees"), async (req: any, res: any, next: any) => {
  if (await seesPrivateDetails(req)) return next();
  return res.status(403).json({ success: false, message: "The full employee download is for HR, Finance and senior management." });
}, async (req: any, res: any) => {
  try {
    const inc = req.query.includeExited === "true", day = new Date().toISOString().slice(0, 10);
    const body = kind === "xlsx" ? await buildMasterWorkbook(inc) : await buildPack(inc);
    await AuditService.logAction({ userId: req.user?.id, action: `Downloaded employee ${kind === "xlsx" ? "master sheet" : "records pack"}`, moduleName: "EmployeeMaster", ipAddress: req.ip, userAgent: req.headers["user-agent"] });
    res.setHeader("Content-Type", kind === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${kind === "xlsx" ? `employee_master_${day}.xlsx` : `employee_records_${day}.zip`}"`);
    res.send(body);
  } catch (e) { console.error("employee download error:", e); res.status(500).json({ success: false, message: "We couldn't prepare the download just now. Please try again." }); }
}];
router.get("/employees/export-master.xlsx", ...fullDownload("xlsx"));
router.get("/employees/export-pack.zip", ...fullDownload("zip"));

// Medical (insurance) policy: seen by the person and HR; written by HR.
// Insurance details are private: looking at Employee Master is not enough, it takes the right to edit it (or being HR).
const ownerOrHr = async (req: any, res: any, next: any) => {
  try {
    if (req.user?.employee_id === req.params.empNo || (await areaLevelFor(req, "employees")) === "edit") return next();
    if (!(await takenAway(req, "employees")) && isHrDepartmentUser(req)) return next();
    if (req.method === "GET" && isHeadOf(req, req.params.empNo)) return next();
    return res.status(403).json({ success: false, message: "Only the person, their department head and HR can see this." });
  } catch (e) { next(e); }
};
router.get("/employee/:empNo/medical", authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, async (req: any, res: any) => {
  const rows = await prisma.$queryRaw<any[]>`select policy_number, insurer, valid_till from hr_medical_policies where employee_id = ${String(req.params.empNo)}`;
  res.json({ success: true, data: rows[0] ?? null, members: await listMembers(String(req.params.empNo)), documents: await listPolicyDocs(String(req.params.empNo)) });
});
router.put("/employee/:empNo/medical", authMiddleware, requireAuth, requireArea("employees"), async (req: any, res: any) => {
  const empNo = String(req.params.empNo);
  const text = (v: unknown) => String(v ?? "").trim().slice(0, 80);
  const number = text(req.body?.policyNumber), insurer = text(req.body?.insurer), validTill = text(req.body?.validTill);
  await prisma.$executeRaw`insert into hr_medical_policies (employee_id, policy_number, insurer, valid_till) values (${empNo}, ${number}, ${insurer}, ${validTill})
    on conflict (employee_id) do update set policy_number = ${number}, insurer = ${insurer}, valid_till = ${validTill}, updated_at = now()`;
  await AuditService.logAction({ userId: req.user?.id, action: "Medical policy details changed", moduleName: "HRMS.Employee", targetEmpno: empNo, entityType: "MedicalPolicy" });
  res.json({ success: true });
});

// The people covered under the policy. The person fills these in from their own profile; HR can do the same for them.
const family = (what: string, f: (empNo: string, req: any) => Promise<unknown>) => async (req: any, res: any) => {
  const empNo = String(req.params.empNo);
  try {
    const data = await f(empNo, req);
    await AuditService.logAction({ userId: req.user?.id, action: `Medical policy: ${what}`, moduleName: "HRMS.Employee", targetEmpno: empNo, entityType: "MedicalPolicy" });
    if (req.user?.employee_id === empNo) await inform("employees", { title: "An employee updated their medical policy details", body: `${empNo}: ${what}.`, entityType: "Employee", entityId: empNo, key: `self-medical:${empNo}:${Date.now()}` }, [empNo]).catch(() => undefined);
    res.json({ success: true, data });
  } catch (e) {
    if (e instanceof FamilyError) return res.status(400).json({ success: false, message: e.message });
    console.error("family member error:", e);
    res.status(500).json({ success: false, message: "We couldn't save that just now. Please try again." });
  }
};
const mid = "/employee/:empNo/medical/members";
router.post(mid, authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, family("person added", (e, r) => createMember(e, r.body)));
router.put(`${mid}/:id`, authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, family("person changed", (e, r) => updateMember(e, String(r.params.id), r.body)));
router.delete(`${mid}/:id`, authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, family("person removed", (e, r) => deleteMember(e, String(r.params.id))));
router.post(`${mid}/:id/documents`, authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, uploadDocumentMiddleware,
  family("document added", async (e, r) => { if (!r.file) throw new FamilyError("Choose a file to upload."); await addDocument(e, String(r.params.id), String(r.body?.type ?? ""), r.file); }));
router.delete(`${mid}/:id/documents/:docId`, authMiddleware, requireAuth, loadEmployeeContext, ownerOrHr, family("document removed", (e, r) => deleteDocument(e, String(r.params.docId))));

// HR attaches the policy document itself; the employee sees it in their own profile.
router.post("/employee/:empNo/medical/documents", authMiddleware, requireAuth, requireArea("employees"), uploadDocumentMiddleware,
  family("policy document added", async (e, r) => { if (!r.file) throw new FamilyError("Choose a file to upload."); await addPolicyDoc(e, r.user?.employee_id ?? null, r.file); }));
router.delete("/employee/:empNo/medical/documents/:docId", authMiddleware, requireAuth, requireArea("employees"), family("policy document removed", (e, r) => deletePolicyDoc(e, String(r.params.docId))));
// A person changes their own ordinary details; HR is told what changed.
router.patch("/employee/:empNo/my-details", authMiddleware, requireAuth, updateMyDetails);

router.get("/employee/:empNo", authMiddleware, requireAuth, loadEmployeeContext, selfOrArea("employees", "empNo", { manager: true, elseIf: (req, target) => isHrDepartmentUser(req) || isAdminDepartmentUser(req) || canAccessEmployeeResource(req, target) }), hideMoneyFromNonPayroll, getEmployeeByEmpNo);
router.put("/employee/:empNo", authMiddleware, requireAuth, requireArea("employees"), hideMoneyFromNonPayroll, updateEmployee);
router.delete("/employee/:empNo", authMiddleware, requireAuth, requireArea("employees"), deleteEmployee);
router.post("/employee/:empNo/reveal-pii", authMiddleware, requireAuth, loadEmployeeContext, selfOrArea("employees", "empNo", { elseIf: canAccessEmployeeResource }), revealPiiRateLimit, revealEmployeePiiField);
router.post("/employee/:empNo/login", authMiddleware, requireAuth, requireArea("employees", { needAll: true }), giveLogin);
router.delete("/employee/:empNo/login", authMiddleware, requireAuth, requireArea("employees", { needAll: true }), removeLogin);
router.post("/employee/:empNo/send-login-details", authMiddleware, requireAuth, requireArea("employees"), sendLoginDetailsHandler);

// Salary Structure / CTC Calculator (HRMS spec 5.3 / 6.2). Writes are
// HR-only. Reads are self-or-HR ONLY - deliberately no
// allowManagerOfTarget, since salary is explicitly excluded from the
// "basic fields" a reporting manager may see (RBAC matrix, Section 3.2).
router.post("/employee/:empNo/salary-structure", authMiddleware, requireAuth, requireArea("payroll"), createSalaryStructureForEmployee);
router.get("/employee/:empNo/salary-structure", authMiddleware, requireAuth, loadEmployeeContext, ownerOrPayroll("empNo"), getSalaryStructureForEmployee);

export default router;
