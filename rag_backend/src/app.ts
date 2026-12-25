import { companyName, loadCompanyName } from "./config/companyName";
import { tallyAdminRoutes, tallyAgentRoutes } from "./routes/tallyConnection.routes";
import { erpMasterRoutes } from "./routes/erpMaster.routes";
import { capsToWords } from "./middleware/capsToWords";
import { openFile } from "./config/fileVault";
import { safeLinks } from "./middleware/safeLinks";
import { sanitizeInput } from "./middleware/sanitizeInput";
import { hostingCookie } from "./middleware/hostingCookie";
import internalRoutes from "./routes/internal.routes";
import { onceOnly } from "./middleware/onceOnly";
import myRequestRoutes from "./routes/myRequests.routes";
import { mayReadStored } from "./utils/storageAccess";
import { resolveInside } from "./config/supabase-storage";
import { decisionAudit } from "./middleware/decisionAudit";
import { settleDecided } from "./middleware/settleDecided";
import "dotenv/config";
import { authMiddleware } from "./middleware/authMiddleware";
import { requireAuth } from "./middleware/rbac";
import { requireArea } from "./utils/areaAccess";
import path from "path";
import fs from "fs";
import express, { Router } from "express";
import prisma from "./prisma/client";
import cors from "cors";
import { securityHeaders, hideInternalErrors, rateLimit, personOrAddress, corsOrigin } from "./middleware/security";
import cookieParser from "cookie-parser";
import { verifyAssetSignature } from "./config/assetStorage";
import authRoutes from "./routes/authRoutes";
import personalizationRoutes from "./routes/personalizationRoutes";
import employeeRoutes from "./routes/employeeRoutes";
import accountAccessRoutes from "./routes/accountAccess.routes";
import accessRoutes from "./routes/accessRoutes";
import payslipRoutes from "./routes/payslipRoutes";
import salaryLedgerRoutes from "./routes/salaryLedgerRoutes";
import employeeQueryRoutes from "./routes/employeeQueryRoutes";
import exportVendorRoutes from "./routes/exportVendorRoutes";
import formSubmissionRoutes from "./routes/formSubmissionRoutes";
import mailRoutes from "./routes/mailRoutes";
import procurementRoutes from "./routes/procurementRoutes";
import inquiryRoutes from "./routes/inquiryRoutes";
import chatRoutes from "./routes/chatRoutes";
import assetRoutes from "./routes/assetRoutes";
import ragRoutes from "./routes/ragRoutes";
import currencyRoutes from "./routes/currencyRoutes";
import fileStorageRoutes from "./routes/fileStorageRoutes";
import storageOnlyRoutes from "./routes/storageOnlyRoutes";
import ragIsCodeRoutes from "./routes/rag.routes";
import offerLetterRoutes from "./routes/offerLetterRoutes";
import auditRoutes from "./routes/audit.routes";
import financeRoutes from "./routes/financeRoutes";
import pmgRoutes from "./routes/pmg.routes";
import tasksRoutes from "./routes/tasks.routes";
import calendarRoutes from "./routes/calendar.routes";
import notificationRoutes from "./routes/notificationRoutes";
import reminderRoutes from "./routes/reminder.routes";
import policyConfigRoutes from "./routes/policyConfigRoutes";
import holidayRoutes from "./routes/holidayRoutes";
import dsiRoutes from "./routes/dsiRoutes";
import mgmtRoutes from "./routes/mgmtRoutes";
import leaveRoutes from "./routes/leaveRoutes";
import reimbursementRoutes from "./routes/reimbursementRoutes";
import attendanceRoutes from "./routes/attendanceRoutes";
import companySettingsRoutes from "./routes/companySettingsRoutes";
import employeeDocumentRoutes from "./routes/employeeDocumentRoutes";
import hrDocumentRoutes from "./routes/hrDocumentRoutes";
import grievanceRoutes from "./routes/grievanceRoutes";
import policyDocumentRoutes from "./routes/policyDocumentRoutes";
import exitRoutes from "./routes/exitRoutes";
import recruitmentRoutes from "./routes/recruitment.routes";
import recruitmentRequestsRoutes from "./routes/recruitmentRequests.routes";
import lateStayRoutes from "./routes/lateStay.routes";
import arrearRequestRoutes from "./routes/arrearRequest.routes";
import requisitionRoutes from "./routes/requisition.routes";
import salaryProposalRoutes from "./routes/salaryProposal.routes";
import hrReportsRoutes from "./routes/hrReports.routes";
import hrDashboardRoutes from "./routes/hrDashboard.routes";
import payrollCalcRoutes from "./routes/payrollCalc.routes";
import trainingRoutes from "./routes/training.routes";
import hrFormsRoutes from "./routes/hrForms.routes";
import hrOverviewRoutes from "./routes/hrOverview.routes";
import { inductionRouter, idCardRouter, ppeRouter, appraisalRouter } from "./routes/hrExtras.routes";
import channelsRoutes from "./routes/channels.routes";
import teamChatRoutes from "./routes/teamChat.routes";
import { attendanceChanged } from "./services/attendancePulse";
import seniorLoginRoutes from "./routes/seniorLogins.routes";
import publicRecruitmentFormRoutes from "./routes/publicRecruitmentForm.routes";
import hiringPipelineRoutes from "./routes/hiringPipeline.routes";
import publicHiringRoutes from "./routes/publicHiring.routes";
import pmgUploadRoutes from "./routes/pmgUpload.routes";
import iclockRoutes from "./routes/iclock.routes";
import phonePunchRoutes from "./routes/phonePunch.routes";
import mfaRoutes from "./routes/mfa.routes";
import pinRoutes from "./routes/pin.routes";
import studentPortalRoutes from "./routes/studentPortal.routes";
import studentsRoutes from "./routes/students.routes";
import directoryRoutes from "./routes/directory.routes";
import assetRegisterRoutes from "./routes/assetRegister.routes";
import assetPartsRoutes from "./routes/assetParts.routes";


const app = express();
// Behind the Docker proxy the real address arrives in X-Forwarded-For; the rate limiter relies on it.
// How many proxies sit in front: 1 behind the Docker web server; set TRUST_PROXY_HOPS for the cloud (verify with
// /internal/whoami), or everyone would share one rate limit.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 1));
app.use(securityHeaders);
app.use(hideInternalErrors);
// Pages anyone can reach without signing in accept only small requests.
app.use(["/api/login", "/api/forgot-password", "/api/verify-reset-code", "/api/reset-password", "/api/refresh", "/api/mfa", "/api/pin", "/api/student", "/api/public"], express.json({ limit: "1mb" }));
app.use(
  cors({
    // Only the apps own origins may call the API from a browser (set CORS_ORIGINS for a public address).
    origin: corsOrigin(),
    credentials: true,
  })
);
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));
app.use(["/api/employee", "/api/employees", "/api/recruitment", "/api/recruitment-requests", "/api/hiring", "/api/onboarding", "/api/candidates", "/api/public", "/api/profile", "/api/my-profile"], capsToWords);
// Sign-in: 10 tries per 15 minutes per address and account, 30 per account from anywhere, 100 per address. Public token pages: 40 a minute. Everything else: 900 a minute.
app.use("/api/login", rateLimit({ windowMs: 15 * 60_000, max: 10, key: (req) => `${req.ip}|${String(req.body?.email ?? req.body?.username ?? "").toLowerCase()}`, message: "Too many sign-in attempts. Please wait 15 minutes and try again." }));
const askedEmail = (req: express.Request) => String(req.body?.email ?? req.body?.username ?? "").trim().toLowerCase();
const slowDown = "Too many attempts. Please wait 15 minutes and try again.";
app.use("/api/login", rateLimit({ windowMs: 15 * 60_000, max: 30, key: askedEmail, message: slowDown }));
app.use("/api/login", rateLimit({ windowMs: 15 * 60_000, max: 100, message: slowDown }));
// PIN: wrong tries pause and then stop an account; these limits also slow anyone trying many numbers. The whole office
// shares one internet address, so the per-address limit is generous.
const askedPerson = (req: express.Request) => String(req.body?.mobile ?? "").replace(/[^0-9]/g, "").slice(-10);
app.use("/api/pin/sign-in", rateLimit({ windowMs: 15 * 60_000, max: 15, key: askedPerson, message: slowDown }));
app.use("/api/pin/forgot", rateLimit({ windowMs: 60 * 60_000, max: 10, key: askedPerson, message: slowDown }));
app.use(["/api/pin/sign-in", "/api/pin/new", "/api/pin/forgot"], rateLimit({ windowMs: 15 * 60_000, max: 200, message: slowDown }));
// Online, mobile number and PIN are the only way in (owner's decision, 2026-11-30). Unset PIN_ONLY to bring passwords back.
if (process.env.PIN_ONLY === "true") {
  app.use(["/api/login", "/api/forgot-password", "/api/verify-reset-code", "/api/reset-password", "/api/set-new-password"], (_req, res) => { res.status(403).json({ message: "Sign in with your mobile number and PIN." }); });
}
// Password reset: the six-digit code is protected by tight limits as well as its own five-guess limit.
app.use(["/api/forgot-password", "/api/verify-reset-code", "/api/reset-password"], rateLimit({ windowMs: 15 * 60_000, max: 20, message: slowDown }));
app.use("/api/forgot-password", rateLimit({ windowMs: 60 * 60_000, max: 5, key: askedEmail, message: slowDown }));
app.use("/api/public", rateLimit({ windowMs: 60_000, max: 40 }));
// Printed on the public forms before anyone signs in.
app.get("/api/public/company", async (_req, res) => { res.json({ name: await loadCompanyName().catch(() => companyName) }); });
app.use("/api", rateLimit({ windowMs: 60_000, max: 900, key: personOrAddress }));
// The product runs as HR only. The other modules' addresses stay switched off unless deliberately turned on, so they
// cannot be used to reach data. Public uploads (candidates attach documents without a login) are limited tightly.
const NON_HR_MODULES = process.env.NON_HR_MODULES === "true";
/** Puts sign-in plus a module grant in front of every exact address a router serves, without touching other routers sharing "/api". */
function guardPaths(r: Router, area: string) {
  for (const l of (r as unknown as { stack: { route?: { path: string } }[] }).stack) if (l.route) app.all("/api" + l.route.path, authMiddleware, requireAuth, requireArea(area));
}
app.use(["/api/storage/upload", "/api/storage-only/upload"], rateLimit({ windowMs: 60_000, max: 20 }));
app.use(cookieParser());
app.use(hostingCookie); // Firebase Hosting forwards only the "__session" cookie
app.use("/internal", internalRoutes); // scheduled jobs, with a key; not forwarded by the website
app.use("/api", safeLinks); // no "javascript:" links stored for someone else to click
app.use("/api", sanitizeInput);
app.use("/api/student", studentPortalRoutes); // students: their own sign-in and their own record
app.use("/api/training-centre", studentsRoutes);
app.use("/api/hr-forms", hrFormsRoutes);
app.use("/api/hr-overview", hrOverviewRoutes);
// Things a double tap must not raise twice.
for (const path of ["/api/leave/apply", "/api/comp-off/request-work", "/api/reimbursements", "/api/grievances", "/api/late-stay", "/api/arrear-requests", "/api/requisitions", "/api/salary-proposals", "/api/attendance/regularisations"]) {
  app.post(path, onceOnly);
}
app.use("/api", decisionAudit); // keeps a record of consents, signatures and decisions
app.use("/api", settleDecided); // a decided request leaves everyone's waiting list
// Anything saved moves the change stamp, so open screens reload themselves (sign-in and "read" markers do not count).
app.use("/api", (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS" && !/\/(refresh|login|logout|read|read-all|team-chat\/read)$/.test(req.path)) {
    res.on("finish", () => { if (res.statusCode < 300) attendanceChanged(); });
  }
  next();
});

// Add a simple test route so we can verify the backend is running
app.get("/api/test", (req, res) => {
  res.json({ message: "Backend is connected and working perfectly!" });
});

// Health for Docker, load balancers and uptime monitors. 200 only if the database answers, 503
// otherwise. Public on purpose and reveals nothing beyond "ok" or "degraded".
app.get("/api/health", async (_req, res) => {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("health check timeout")), 3000)),
    ]);
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "degraded" });
  }
});

// Local-disk storage (replaces Cloudflare R2 / Supabase Storage for the
// offline self-hosted deployment - see config/supabase-storage.ts).
// Public bucket: department form documents + RAG-extracted images.
const localStorageRoot =
  process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), "uploads", "storage");
// Uploaded documents hold personal data: only people who are signed in may fetch them.
app.use("/storage", authMiddleware, requireAuth, async (req, res) => {
  let file: string;
  try {
    file = resolveInside(localStorageRoot, decodeURIComponent(req.path).replace(/^\/+/, ""));
  } catch {
    return res.status(400).json({ message: "That address isn't available." });
  }
  if (req.path.includes("/.") || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.status(404).json({ message: "Not found" });
  // Judged on where the file really is (after any ../ in the address), without the bucket name.
  const inBucket = path.relative(path.resolve(localStorageRoot), file).split(path.sep).slice(1).join("/");
  if (!(await mayReadStored(req as never, inBucket))) return res.status(404).json({ message: "Not found" });
  // Stored files are encrypted; they are opened here, only for a signed-in person, and never cached.
  res.type(path.extname(file) || "application/octet-stream");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  return res.send(openFile(fs.readFileSync(file)));
});

// Private bucket (asset/serial-plate photos): never served statically,
// only via an HMAC-signed, time-limited URL - see config/assetStorage.ts.
app.get("/storage-private/:bucket/*splat", (req, res) => {
  const { bucket } = req.params;
  const storagePath = ((req.params as any).splat as string[]).join("/");
  const expires = Number(req.query.expires);
  const sig = String(req.query.sig || "");
  if (!storagePath || !expires || !sig) {
    return res.status(400).json({ message: "This link needs a signature." });
  }
  if (!verifyAssetSignature(storagePath, bucket, expires, sig)) {
    return res.status(403).json({ message: "This link has expired. Please request a new one." });
  }
  let absPath: string;
  try {
    absPath = resolveInside(path.join(localStorageRoot, String(bucket)), storagePath);
  } catch {
    return res.status(400).json({ message: "That address isn't available." });
  }
  if (!fs.existsSync(absPath)) {
    return res.status(404).json({ message: "Not found" });
  }
  res.type(path.extname(absPath) || "application/octet-stream");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.send(openFile(fs.readFileSync(absPath)));
});

app.use("/api", authRoutes);
app.use("/api", personalizationRoutes);
app.use("/api", employeeRoutes);
app.use("/api", accountAccessRoutes);
app.use("/api", accessRoutes);
app.use("/api", teamChatRoutes);
app.use("/api", seniorLoginRoutes);
app.use("/api", payslipRoutes);
app.use("/api", salaryLedgerRoutes);
if (NON_HR_MODULES) app.use("/api", employeeQueryRoutes); // AI database questions: not part of the HR product
app.use("/api", formSubmissionRoutes);
app.use("/api", mailRoutes);
if (NON_HR_MODULES) app.use("/api", chatRoutes);
app.use("/api", assetRoutes);
if (NON_HR_MODULES) app.use("/api", ragRoutes);
if (NON_HR_MODULES) app.use("/api/currency", currencyRoutes);
app.use("/api", fileStorageRoutes);
app.use("/api", storageOnlyRoutes);
if (NON_HR_MODULES) app.use("/api/rag", ragIsCodeRoutes);
app.use("/api", offerLetterRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api", directoryRoutes); // the people list behind the pickers
app.use("/api", assetRegisterRoutes);
app.use("/api", assetPartsRoutes);
// Projects, tasks and the task calendar are not in the HR product, and expect database row rules that do not exist.
// They need ownership checks in code before they are ever switched on.
// The business modules outside HR. Each address is behind sign-in and the module's own grant in Access & Roles (nobody
// holds it by default), so only the people given it can reach it. The AI database, search and currency routes stay off.
app.use(["/api/pmg", "/api/tasks", "/api/calendar"], authMiddleware, requireAuth, requireArea("work_modules"));
app.use("/api/finance", authMiddleware, requireAuth, requireArea("finance_modules"));
for (const r of [exportVendorRoutes, procurementRoutes, inquiryRoutes, pmgUploadRoutes] as Router[]) guardPaths(r, "work_modules");
app.use("/api/pmg", pmgRoutes);
app.use("/api/tasks", tasksRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/erp/tally", tallyAdminRoutes); // each route carries its own sign-in and the erp_modules grant
app.use("/api/erp/master", erpMasterRoutes); // items, parties, units, numbering: erp_master grant
app.use("/api/tally-agent", tallyAgentRoutes); // the agent on the customer's PC, with its own key
app.use("/api", exportVendorRoutes, procurementRoutes, inquiryRoutes, pmgUploadRoutes);
app.use("/api", notificationRoutes);
app.use("/api", reminderRoutes);
app.use("/api", policyConfigRoutes);
app.use("/api", holidayRoutes);
app.use("/api", dsiRoutes);
app.use("/api", mgmtRoutes);
app.use("/api", leaveRoutes);
app.use("/api", reimbursementRoutes);
app.use("/api", attendanceRoutes);
app.use("/api", companySettingsRoutes);
app.use("/api", employeeDocumentRoutes);
app.use("/api", hrDocumentRoutes);
app.use("/api", grievanceRoutes);
app.use("/api", policyDocumentRoutes);
app.use("/api", exitRoutes);
app.use("/api/recruitment", recruitmentRoutes);
app.use("/api/recruitment-requests", recruitmentRequestsRoutes);
app.use("/api/late-stay", lateStayRoutes);
app.use("/api/arrear-requests", arrearRequestRoutes);
app.use("/api/my-requests", myRequestRoutes); // edit or withdraw your own request while nobody has acted on it
app.use("/api/requisitions", requisitionRoutes);
app.use("/api/salary-proposals", salaryProposalRoutes);
app.use("/api/hr-reports", hrReportsRoutes);
app.use("/api/hr-dashboard", hrDashboardRoutes);
app.use("/api/phone-punch", phonePunchRoutes);
app.use("/api", mfaRoutes);
app.use("/api", pinRoutes);
app.use("/api/payroll-calc", payrollCalcRoutes);
app.use("/api/training", trainingRoutes);
app.use("/api/induction", inductionRouter);
app.use("/api/id-cards", idCardRouter);
app.use("/api/ppe", ppeRouter);
app.use("/api/appraisals", appraisalRouter);
app.use("/api/channels", channelsRoutes);
app.use("/api", publicRecruitmentFormRoutes);
app.use("/api", hiringPipelineRoutes);
app.use("/api", publicHiringRoutes);

// eSSL / ZKTeco biometric device push (ADMS). Mounted at the domain root
// because the device firmware uses fixed /iclock/* paths and cannot send
// auth; the router validates the device serial itself.
app.use(iclockRoutes);

// Single-box LAN deployment: when FRONTEND_DIST_PATH is set, this API
// process also serves the built React SPA so the whole app is reachable on
// one port with no separate Vite process or CORS hop. Unset on Render,
// where Cloudflare Pages serves the frontend instead.
const frontendDistPath = process.env.FRONTEND_DIST_PATH;
if (frontendDistPath && fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get(/^(?!\/api\/|\/iclock).*$/, (_req, res) => {
    res.sendFile(path.join(frontendDistPath, "index.html"));
  });
}

// Last in the chain: any error that reaches here is answered with a plain message. Expresss
// default handler sends the stack trace to the browser whenever NODE_ENV is not "production".
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(err);
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error("[error]", req.method, req.path, status, err?.message || err);
  res.status(status).json({ message: status < 500 ? "We couldn't read that request." : "That didn't go through. Please try again." });
});

export default app;
