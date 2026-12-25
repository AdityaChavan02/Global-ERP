/* eslint-disable react-refresh/only-export-components -- routing manifest:
   lazy() route components and the router are module data, not an HMR unit. */
import { PrivacyPage, DeleteDataPage } from "./components/LegalPages";
import { lazy, Suspense } from "react";
import { createBrowserRouter, Outlet, Navigate, useRouteError, isRouteErrorResponse } from "react-router";
import Login from "./components/Login";


const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const AssetManagementForm = lazy(() => import("./components/AssetManagementForm"));
const AssetProfile = lazy(() => import("./components/AssetProfile"));
const VendorAssetProfile = lazy(() => import("./components/VendorAssetProfile"));
const ProcurementDashboard = lazy(() => import("./components/VendorManagementDashboard"));
const PMGDashboard = lazy(() => import("./components/PMGDashboard"));
const PmgProjectsView = lazy(() => import("./components/pmg/PmgProjectsView"));
const PmgMasterDeliverables = lazy(() => import("./components/pmg/PmgMasterDeliverables"));
const PmgVendorMasterData = lazy(() => import("./components/pmg/PmgVendorMasterData"));
const VendorRegistrationPage = lazy(() => import("./components/VendorRegistrationPage"));
const CandidatePortal = lazy(() => import("./components/CandidatePortal"));
const ExportVendorRegistrationForm = lazy(() => import("./components/ExportVendorRegistrationForm"));
const ExportDashboard = lazy(() => import("./components/ExportDashboard"));
const ESIForm1 = lazy(() => import("./components/ESIForm1"));
const EPFDeclarationForm = lazy(() => import("./components/EPFDeclarationForm"));
const EPFForm2 = lazy(() => import("./components/NominationandDeclarationForm"));
const VendorRegistrationSuccess = lazy(() => import("./components/VendorRegistrationSuccess"));
const ExportInquiryForms = lazy(() => import("./components/exportInquiryForms"));
const ExportInquiryFormPage = lazy(() => import("./components/ExportInquiryForm").then((m) => ({ default: m.ExportInquiryForm })));
const FinanceProjectBilling = lazy(() => import("./components/FinanceProjectBilling"));
const FinanceProjectCollections = lazy(() => import("./components/FinanceProjectCollections"));
const FinanceTravelAnalytics = lazy(() => import("./components/FinanceTravelAnalytics"));
const FinanceTravelClaims = lazy(() => import("./components/FinanceTravelClaims"));
const MechanicalDashboard = lazy(() => import("./components/MechanicalDashboard"));
const TallyConnection = lazy(() => import("./components/erp/TallyConnection"));
const TallyData = lazy(() => import("./components/erp/TallyData"));
const TallySend = lazy(() => import("./components/erp/TallySend"));
const FinanceDashboard = lazy(() => import("./components/FinanceDashboard"));
const DeliveryHeadDashboard = lazy(() => import("./components/DeliveryHeadDashboard"));
const DesignProjects = lazy(() => import("./components/design/DesignProjects"));
const DrawingRegister = lazy(() => import("./components/design/DrawingRegister"));

const HRDashboard = lazy(() => import("./components/hrms/HRDashboard"));
const RecruitmentTracker = lazy(() => import("./components/hrms/RecruitmentTracker"));
const RecruitmentLogs = lazy(() => import("./components/hrms/RecruitmentLogs"));
const RecruitmentRequests = lazy(() => import("./components/hrms/RecruitmentRequests"));
const InterviewApplicationForm = lazy(() => import("./components/recruitment/InterviewApplicationForm"));
const RoleBriefPage = lazy(() => import("./components/recruitment/RoleBriefPage"));
const InterviewFeedbackForm = lazy(() => import("./components/recruitment/InterviewFeedbackForm"));
const OnboardingHrms = lazy(() => import("./components/hrms/OnboardingHrms"));
const OfferLettersHrms = lazy(() => import("./components/hrms/OfferLettersHrms"));
const PayslipGenerationHrms = lazy(() => import("./components/hrms/PayslipGenerationHrms"));
const AdvancesHrms = lazy(() => import("./components/hrms/AdvancesHrms"));
const SalaryAndPayslips = lazy(() => import("./components/hrms/SalaryAndPayslips"));
const EmployeeSalaryDetail = lazy(() => import("./components/hrms/EmployeeSalaryDetail"));
const LeaveHrms = lazy(() => import("./components/hrms/LeaveHrms"));
const PolicyConfigHrms = lazy(() => import("./components/hrms/PolicyConfigHrms"));
const CompanySettingsHrms = lazy(() => import("./components/hrms/CompanySettingsHrms"));
const HelpHrms = lazy(() => import("./components/hrms/HelpHrms"));
const ContractorsHrms = lazy(() => import("./components/hrms/ContractorsHrms"));
const AccessRolesHrms = lazy(() => import("./components/hrms/AccessRolesHrms"));
const ManagementInsightsPage = lazy(() => import("./components/hrms/ManagementInsights"));
const TeamReviews = lazy(() => import("./components/hrms/TeamReviews"));
const AttendanceHrms = lazy(() => import("./components/hrms/AttendanceHrms"));
const LateStayHrms = lazy(() => import("./components/hrms/LateStayHrms"));
const ManpowerRequisitionHrms = lazy(() => import("./components/hrms/ManpowerRequisitionHrms"));
const SalaryDecisionsHrms = lazy(() => import("./components/hrms/SalaryDecisionsHrms"));
const SkillMatrixPage = lazy(() => import("./components/training/SkillMatrixPage"));
const FormsPage = lazy(() => import("./components/forms/FormsPage"));
const OrgChartPage = lazy(() => import("./components/forms/OrgChartPage"));
const HrMisPage = lazy(() => import("./components/forms/HrMisPage"));
const StudentsPage = lazy(() => import("./components/training/StudentsPage"));
const BatchesPage = lazy(() => import("./components/training/BatchesPage"));
const StudentPortal = lazy(() => import("./components/training/StudentPortal"));
const TrainingHrms = lazy(() => import("./components/hrms/TrainingHrms"));
const MyTrainingsHrms = lazy(() => import("./components/hrms/MyTrainingsHrms"));
const InductionHrms = lazy(() => import("./components/hrms/InductionHrms"));
const EmployeeRecordsHrms = lazy(() => import("./components/hrms/EmployeeRecordsHrms"));
const HrReportsHrms = lazy(() => import("./components/hrms/HrReportsHrms"));
const PerformanceHrms = lazy(() => import("./components/hrms/PerformanceHrms"));
const AttendanceComplianceHrms = lazy(() => import("./components/hrms/AttendanceComplianceHrms"));
const BiometricDevicesHrms = lazy(() => import("./components/hrms/BiometricDevicesHrms"));
const DocumentsHrms = lazy(() => import("./components/hrms/DocumentsHrms"));
const GrievanceHrms = lazy(() => import("./components/hrms/GrievanceHrms"));
const CompanyPoliciesHrms = lazy(() => import("./components/hrms/CompanyPoliciesHrms"));
import AppShell from "./components/shell/AppShell";
const LandingRedirect = lazy(() => import("./components/shell/LandingRedirect"));
const MobileHub = lazy(() => import("./components/shell/mobile/MobileHub"));
const CeoDashboard = lazy(() => import("./components/CeoDashboard"));
const SystemAdminDashboard = lazy(() => import("./components/SystemAdminDashboard"));
const SettingsPage = lazy(() => import("./components/shell/SettingsPage"));
const TasksPage = lazy(() => import("./components/tasks/TasksPage"));
const ChannelsPage = lazy(() => import("./components/channels/ChannelsPage"));
const TeamChat = lazy(() => import("./components/teamchat/TeamChat"));
const InboxPage = lazy(() => import("./components/InboxPage"));
const MyArrearRequests = lazy(() => import("./components/hrms/ArrearRequests"));
const DecisionsPage = lazy(() => import("./components/DecisionsPage"));
const PhonePunchHrms = lazy(() => import("./components/hrms/PhonePunchHrms"));
const PhonePunchAdminHrms = lazy(() => import("./components/hrms/PhonePunchAdminHrms"));
const PunchPlacesHrms = lazy(() => import("./components/hrms/PunchPlacesHrms"));
const AuditPage = lazy(() => import("./components/AuditPage"));
const ReimbursementHrms = lazy(() => import("./components/hrms/ReimbursementHrms"));

const EmployeeEditPage = lazy(() => import("./components/hrms/EmployeeEditPage"));
const MyDashboardHrms = lazy(() => import("./components/hrms/MyDashboardHrms"));
const DsiHrms = lazy(() => import("./components/hrms/DsiHrms"));
const MgmtTasksHrms = lazy(() => import("./components/hrms/MgmtTasksHrms"));
const GratuityHrms = lazy(() => import("./components/hrms/GratuityHrms"));
const MyHolidays = lazy(() => import("./components/hrms/MyHolidays"));
const ReviewsHrms = lazy(() => import("./components/hrms/ReviewsHrms"));


const ExitProcessPage = lazy(() => import("./components/hrms/ExitProcessPage"));
const ExitOverviewPage = lazy(() => import("./components/hrms/ExitOverviewPage"));
const OfferAcceptPage = lazy(() => import("./components/hiring/OfferAcceptPage"));
const AgreementSignPage = lazy(() => import("./components/hiring/AgreementSignPage"));
const ExitInterviewPublicPage = lazy(() => import("./components/hiring/ExitInterviewPublicPage"));
const ITAssetsHrms = lazy(() => import("./components/hrms/ITAssetsHrms"));
const AssetManagement = lazy(() => import("./components/hrms/assets/AssetsPage"));
const MyAssets = lazy(() => import("./components/hrms/assets/AssetsPage").then((m) => ({ default: m.MyAssets })));
import { getCurrentUser, isHr, managesArea, canEditArea, areaScope } from "./utils/auth";

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="h-6 w-6 rounded-full border-2 border-border border-t-primary animate-spin" />
    </div>
  );
}

/** Router-level error screen. Replaces React Router's stock "Unexpected
 *  Application Error" page. A failed chunk fetch (stale deploy) that slips
 *  past the reload handler in lib/chunkReload lands here - offer the reload
 *  and, if we have not already bounced this tab, do it automatically. */
function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error ?? "Something unexpected happened. Please try again.");
  const isChunkError = /dynamically imported module|module script failed|Loading chunk/i.test(message);

  let autoReloading = false;
  if (isChunkError && typeof window !== "undefined") {
    const KEY = "global-erp:chunk-reload-at";
    let last = 0;
    try { last = Number(sessionStorage.getItem(KEY) ?? 0); } catch { /* ignore */ }
    if (Date.now() - last > 15_000) {
      try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
      autoReloading = true;
      window.location.reload();
    }
  }

  // A stale chunk after a deploy: the tab is refreshing itself right now, so
  // show a plain spinner rather than flashing an error card. The card only
  // appears if the reload already ran and it still failed (broken deploy).
  if (autoReloading) return <RouteFallback />;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-6">
      <div className="max-w-sm text-center">
        <div className="text-label font-semibold text-foreground mb-1">
          {isChunkError ? "A new version is available" : "That didn't go as planned. Please try again in a moment."}
        </div>
        <p className="text-caption text-muted-foreground mb-4">
          {isChunkError
            ? "The app updated while this tab was open. Reload to get the latest version."
            : "This page needs a quick refresh. Please reload it, and we'll take it from there."}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-9 rounded-field bg-primary px-4 text-label font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Reload
        </button>
        {!isChunkError && import.meta.env.DEV && (
          <pre className="mt-4 max-h-48 overflow-auto rounded-field bg-muted p-2 text-left text-caption text-muted-foreground">
            {message}
          </pre>
        )}
      </div>
    </div>
  );
}

function SuspenseLayout() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Outlet />
    </Suspense>
  );
}

function HrmsEmployeeMaster() {
  return <AdminDashboard initialTab="master" showTabNavigation={false} showMasterActions={canEditArea(getCurrentUser(), "employees")} teamOnly={areaScope(getCurrentUser(), "employees") === "BELOW"} />;
}

export const router = createBrowserRouter([
  {
    Component: SuspenseLayout,
    ErrorBoundary: RouteError,
    children: [
  { path: "/", Component: Login },
  { path: "/privacy", Component: PrivacyPage },
  { path: "/delete-data", Component: DeleteDataPage },
  { path: "/student", Component: StudentPortal }, // students sign in here, apart from the staff app

  // Unified app shell (navbar + left sidebar + Copilot panel): dashboard,
  // AI chat, and every HRMS page live here now, all reachable from one
  // consistent sidebar instead of separate full-page dashboards.
  {
    Component: AppShell,
    children: [
      { path: "/dashboard", Component: LandingRedirect },
      { path: "/menu/:hubId", Component: MobileHub },
      { path: "/ceo-overview", Component: CeoDashboard },
      { path: "/system-admin", Component: SystemAdminDashboard },
      { path: "/settings", Component: SettingsPage },
      { path: "/inbox", Component: InboxPage },
      { path: "/decisions", Component: DecisionsPage },
      { path: "/hrms/my-punch", Component: PhonePunchHrms },
      { path: "/hrms/punch-places", Component: PunchPlacesHrms },
      // Punch review lives on the Attendance screen now.
      { path: "/hrms/phone-punch", element: <Navigate to="/hrms/attendance/compliance" replace /> },

      { path: "/audit", Component: AuditPage },
      { path: "/tasks", Component: TasksPage },

      { path: "/channels", Component: ChannelsPage },
      { path: "/chat", Component: TeamChat },
      { path: "/hrms", Component: HrmsEmployeeMaster },
      { path: "/hrms/employees", Component: HrmsEmployeeMaster },
      { path: "/hrms/reimbursement", Component: ReimbursementHrms },
      { path: "/hrms/employees/:empNo/edit", Component: EmployeeEditPage },
      { path: "/hrms/dashboard", Component: HRDashboard },
      { path: "/hrms/recruitment", Component: RecruitmentTracker },
      { path: "/hrms/recruitment-logs", Component: RecruitmentLogs },
      { path: "/hrms/recruitment/applications", element: <Navigate to="/hrms/recruitment-logs" replace /> },
      { path: "/hrms/recruitment/feedback", element: <Navigate to="/hrms/recruitment-logs" replace /> },
      { path: "/hrms/recruitment/offer-letters", element: <Navigate to="/hrms/recruitment-logs" replace /> },
      { path: "/hrms/onboarding", Component: OnboardingHrms },
      { path: "/hrms/agreements", element: <Navigate to="/hrms/recruitment-logs?tab=appointments" replace /> },
      { path: "/hrms/it-assets", element: <Navigate to="/hrms/recruitment-logs?tab=assets" replace /> },
      { path: "/hrms/offer-letters", Component: OfferLettersHrms },
      { path: "/hrms/payroll", Component: PayslipGenerationHrms },
      { path: "/hrms/advances", Component: AdvancesHrms },
      { path: "/hrms/salary-payslips", Component: SalaryAndPayslips },
      { path: "/hrms/my-salary", Component: SalaryAndPayslips },
      { path: "/hrms/my-dashboard", Component: MyDashboardHrms },
      { path: "/hrms/my-dsi", Component: DsiHrms },
      { path: "/hrms/dsi-records", Component: DsiHrms },
      { path: "/hrms/gratuity", Component: GratuityHrms },
      { path: "/hrms/my-mgmt-tasks", Component: MgmtTasksHrms },
      { path: "/hrms/mgmt-tasks", Component: MgmtTasksHrms },
      { path: "/hrms/my-holidays", Component: MyHolidays },

      // My HR portal: employee-side views of the shared HR pages. They keep
      // the "My HR" rail space (the /hrms/my- prefix); the components render
      // their own employee view.
      { path: "/hrms/my-leave", Component: LeaveHrms },
      { path: "/hrms/my-reimbursement", Component: ReimbursementHrms },
      { path: "/hrms/my-attendance", Component: AttendanceHrms },
      { path: "/hrms/late-stay", element: <LateStayHrms mode="manage" /> },
      { path: "/hrms/my-late-stay", element: <LateStayHrms mode="mine" /> },
      { path: "/hrms/my-arrear", Component: MyArrearRequests },
      { path: "/hrms/manpower", Component: ManpowerRequisitionHrms },
      { path: "/hrms/salary-decisions", Component: SalaryDecisionsHrms },
      { path: "/hrms/training", Component: TrainingHrms },
      { path: "/hrms/training/skills", Component: SkillMatrixPage },
      { path: "/hrms/forms", Component: FormsPage },
      { path: "/hrms/forms/:kind", Component: FormsPage },
      { path: "/hrms/org-chart", Component: OrgChartPage },
      { path: "/hrms/mis", Component: HrMisPage },
      { path: "/hrms/training/students", Component: StudentsPage },
      { path: "/hrms/training/batches", Component: BatchesPage },
      { path: "/hrms/my-trainings", Component: MyTrainingsHrms },
      { path: "/hrms/induction", element: <InductionHrms mode="manage" /> },
      { path: "/hrms/my-induction", element: <InductionHrms mode="mine" /> },
      { path: "/hrms/employee-records", Component: EmployeeRecordsHrms },
      { path: "/hrms/reports", Component: HrReportsHrms },
      { path: "/hrms/performance", element: <PerformanceHrms mode="manage" /> },
      { path: "/hrms/my-performance", element: <PerformanceHrms mode="mine" /> },
      { path: "/hrms/my-documents", Component: DocumentsHrms },
      { path: "/hrms/my-it-assets", Component: MyAssets },
      { path: "/hrms/my-grievance", Component: GrievanceHrms },
      { path: "/hrms/recruitment-requests", Component: RecruitmentRequests },
      { path: "/hrms/my-company-policies", Component: CompanyPoliciesHrms },
      { path: "/hrms/exit", Component: ExitOverviewPage },
      { path: "/hrms/exit/checklist", element: <ExitProcessPage slice="checklist" /> },
      { path: "/hrms/exit/handover", element: <ExitProcessPage slice="handover" /> },
      { path: "/hrms/exit/no-dues", element: <ExitProcessPage slice="noDues" /> },
      { path: "/hrms/exit/settlement", element: <ExitProcessPage slice="settlement" /> },
      { path: "/hrms/exit/interview", element: <ExitProcessPage slice="exitInterview" /> },
      { path: "/hrms/it-assets", Component: ITAssetsHrms },
      { path: "/hrms/asset-register", element: <AssetManagement view="dashboard" /> },
      { path: "/hrms/asset-register/company", element: <AssetManagement view="company" /> },
      { path: "/hrms/asset-register/employees", element: <AssetManagement view="employees" /> },
      { path: "/hrms/asset-register/maintenance", element: <AssetManagement view="maintenance" /> },
      { path: "/hrms/asset-register/consumables", element: <AssetManagement view="consumables" /> },
      { path: "/hrms/employees/:empNo/salary", Component: EmployeeSalaryDetail },
      { path: "/hrms/leave", Component: LeaveHrms },
      { path: "/hrms/policy", Component: PolicyConfigHrms },
      { path: "/hrms/company-settings", Component: CompanySettingsHrms },
      { path: "/hrms/help", Component: HelpHrms },
      { path: "/hrms/contractors", Component: ContractorsHrms },
      { path: "/hrms/access", Component: AccessRolesHrms },
      { path: "/hrms/insights", Component: ManagementInsightsPage },
      { path: "/hrms/team-reviews", Component: ReviewsHrms },

      { path: "/hrms/attendance", Component: AttendanceHrms },
      { path: "/hrms/attendance/compliance", Component: AttendanceComplianceHrms },
      { path: "/hrms/attendance/biometric", Component: BiometricDevicesHrms },
      { path: "/hrms/documents", Component: DocumentsHrms },
      { path: "/hrms/grievance", Component: GrievanceHrms },
      { path: "/hrms/my-payslips", Component: SalaryAndPayslips },
      { path: "/hrms/company-policies", Component: CompanyPoliciesHrms },
      { path: "/mechanical-dashboard", Component: MechanicalDashboard },
      // No dedicated StructuralDashboard component exists yet (unlike Mechanical) -
      // this used to be a dead link (login redirect + a chat.tsx link both pointed
      // here with nothing registered, giving a 404 on direct nav). Routing to the
      // Design module is the closest existing equivalent until one is built.
      { path: "/structural-dashboard", element: <Navigate to="/design/projects" replace /> },
      { path: "/erp/tally", Component: TallyConnection },
      { path: "/erp/tally-data", Component: TallyData },
      { path: "/erp/tally-send", Component: TallySend },
      { path: "/finance-dashboard", Component: FinanceDashboard },
      { path: "/design/projects", Component: DesignProjects },
      { path: "/design/register/:projectId", Component: DrawingRegister },
      { path: "/finance/travel-analytics", Component: FinanceTravelAnalytics },
      { path: "/finance/travel-claims", Component: FinanceTravelClaims },
      { path: "/finance/billing", Component: FinanceProjectBilling },
      { path: "/finance/collections", Component: FinanceProjectCollections },
      { path: "/export-dashboard", Component: ExportDashboard },
      { path: "/delivery-head-dashboard", Component: DeliveryHeadDashboard },
      { path: "/admin-dashboard", Component: AdminDashboard },
      { path: "/vendor-management", Component: ProcurementDashboard },
      { path: "/procurement-dashboard", Component: ProcurementDashboard },
      { path: "/pmg-dashboard", Component: PMGDashboard },
      { path: "/pmg-projects", Component: PmgProjectsView },
      { path: "/pmg/master-deliverables", Component: PmgMasterDeliverables },
      { path: "/pmg/vendor-master-data", Component: PmgVendorMasterData },
    ],
  },

  // Standalone pages reached without the internal app shell: external
  // vendor/candidate-facing forms and post-login utility pages.
  { path: "/asset-management", Component: AssetManagementForm },
  { path: "/asset-profile/:employeeId", Component: AssetProfile },
  { path: "/vendor-profile/:recordId", Component: VendorAssetProfile },

  { path: "/candidate-portal", Component: CandidatePortal },
  // Recruitment - candidate / interviewer token forms
  { path: "/interview-application", Component: InterviewApplicationForm },
  { path: "/role-brief", Component: RoleBriefPage },
  { path: "/interview-feedback", Component: InterviewFeedbackForm },
  // Hiring pipeline - candidate token pages
  { path: "/offer/:token", Component: OfferAcceptPage },
  { path: "/agreement/:token", Component: AgreementSignPage },
  { path: "/exit-interview/:token", Component: ExitInterviewPublicPage },
  // Export Vendor Onboarding
  { path: "/export/vendor-registration", Component: ExportVendorRegistrationForm },
  { path: "/export-vendor-registration", Component: ExportVendorRegistrationForm },
  // Export Inquiry - vendor-facing form (token-based Ocean Freight)
  { path: "/export/inquiry-form", Component: ExportInquiryForms },
  // Export Inquiry - package-based multi-form portal
  { path: "/export/inquiry", Component: ExportInquiryFormPage },
  // Admin HR forms
  { path: "/esi-form", Component: ESIForm1 },
  { path: "/epf-form", Component: EPFDeclarationForm },
  { path: "/nomination-form", Component: EPFForm2 },
  { path: "/vendor-registration", Component: VendorRegistrationPage },
  { path: "/vendor-registration-success", Component: VendorRegistrationSuccess },
    ],
  },
  // An old bookmark or a mistyped address goes to the dashboard rather than an error page.
  { path: "*", element: <Navigate to="/dashboard" replace /> },
]);
