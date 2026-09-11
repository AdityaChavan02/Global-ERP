import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes";
import personalizationRoutes from "./routes/personalizationRoutes";
import employeeRoutes from "./routes/employeeRoutes";
import accountAccessRoutes from "./routes/accountAccess.routes";
import payslipRoutes from "./routes/payslipRoutes";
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
import leaveRoutes from "./routes/leaveRoutes";
import reimbursementRoutes from "./routes/reimbursementRoutes";
import attendanceRoutes from "./routes/attendanceRoutes";
import employeeDocumentRoutes from "./routes/employeeDocumentRoutes";
import hrDocumentRoutes from "./routes/hrDocumentRoutes";
import grievanceRoutes from "./routes/grievanceRoutes";
import policyDocumentRoutes from "./routes/policyDocumentRoutes";
import exitRoutes from "./routes/exitRoutes";
import recruitmentRoutes from "./routes/recruitment.routes";
import recruitmentRequestsRoutes from "./routes/recruitmentRequests.routes";
import channelsRoutes from "./routes/channels.routes";
import publicRecruitmentFormRoutes from "./routes/publicRecruitmentForm.routes";
import hiringPipelineRoutes from "./routes/hiringPipeline.routes";
import publicHiringRoutes from "./routes/publicHiring.routes";
import flagRoutes from "./routes/flag.routes";
import pmgUploadRoutes from "./routes/pmgUpload.routes";
import iclockRoutes from "./routes/iclock.routes";


const app = express();
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cookieParser());

// Add a simple test route so we can verify the backend is running
app.get("/api/test", (req, res) => {
  res.json({ message: "Backend is connected and working perfectly!" });
});

app.use("/api", authRoutes);
app.use("/api", personalizationRoutes);
app.use("/api", employeeRoutes);
app.use("/api", accountAccessRoutes);
app.use("/api", payslipRoutes);
app.use("/api", employeeQueryRoutes);
app.use("/api", exportVendorRoutes);
app.use("/api", formSubmissionRoutes);
app.use("/api", procurementRoutes);
app.use("/api", mailRoutes);
app.use("/api", inquiryRoutes);
app.use("/api", chatRoutes);
app.use("/api", assetRoutes);
app.use("/api", ragRoutes);
app.use("/api/currency", currencyRoutes);
app.use("/api", fileStorageRoutes);
app.use("/api", storageOnlyRoutes);
app.use("/api/rag", ragIsCodeRoutes);
app.use("/api", offerLetterRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api/pmg", pmgRoutes);
app.use("/api/tasks", tasksRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api", notificationRoutes);
app.use("/api", reminderRoutes);
app.use("/api", policyConfigRoutes);
app.use("/api", holidayRoutes);
app.use("/api", leaveRoutes);
app.use("/api", reimbursementRoutes);
app.use("/api", attendanceRoutes);
app.use("/api", employeeDocumentRoutes);
app.use("/api", hrDocumentRoutes);
app.use("/api", grievanceRoutes);
app.use("/api", policyDocumentRoutes);
app.use("/api", exitRoutes);
app.use("/api/recruitment", recruitmentRoutes);
app.use("/api/recruitment-requests", recruitmentRequestsRoutes);
app.use("/api/channels", channelsRoutes);
app.use("/api", publicRecruitmentFormRoutes);
app.use("/api", hiringPipelineRoutes);
app.use("/api", publicHiringRoutes);
app.use("/api", flagRoutes);
app.use("/api", pmgUploadRoutes);

// eSSL / ZKTeco biometric device push (ADMS). Mounted at the domain root
// because the device firmware uses fixed /iclock/* paths and cannot send
// auth; the router validates the device serial itself.
app.use(iclockRoutes);

export default app;
