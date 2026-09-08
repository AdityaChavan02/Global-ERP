import { createBrowserRouter } from "react-router";
import Login from "./components/Login";
import Chat from "./components/chat";
import EmployeeProfile from "./components/EmployeeProfile";
import AdminDashboard from "./components/AdminDashboard";
import AssetManagementForm from "./components/AssetManagementForm";
import AssetProfile from "./components/AssetProfile";
import VendorAssetProfile from "./components/VendorAssetProfile";
import ProcurementDashboard from "./components/VendorManagementDashboard";
import PMGDashboard from "./components/PMGDashboard";
import PmgProjectsView from "./components/pmg/PmgProjectsView";
import PmgMasterDeliverables from "./components/pmg/PmgMasterDeliverables";
import PmgVendorMasterData from "./components/pmg/PmgVendorMasterData";
import VendorRegistrationPage from "./components/VendorRegistrationPage";
import CandidatePortal from "./components/CandidatePortal";
import ExportVendorRegistrationForm from "./components/ExportVendorRegistrationForm";
import ExportDashboard from "./components/ExportDashboard";
import ESIForm1 from "./components/ESIForm1";
import EPFDeclarationForm from "./components/EPFDeclarationForm";
import EPFForm2 from "./components/NominationandDeclarationForm";
import VendorRegistrationSuccess from "./components/VendorRegistrationSuccess";
import ExportInquiryForms from "./components/exportInquiryForms";
import { ExportInquiryForm as ExportInquiryFormPage } from "./components/ExportInquiryForm";
import StructuralDashboard from "./components/StructuralDashboard";
import FinanceDashboard from "./components/FinanceDashboard";
import FinanceProjectBilling from "./components/FinanceProjectBilling";
import FinanceProjectCollections from "./components/FinanceProjectCollections";
import FinanceTravelAnalytics from "./components/FinanceTravelAnalytics";
import FinanceTravelClaims from "./components/FinanceTravelClaims";
import ArchitectureDashboard from "./components/ArchitectureDashboard";
import MechanicalDashboard from "./components/MechanicalDashboard";
import ElectricalDashboard from "./components/ElectricalDashboard";
import PlumbingDashboard from "./components/PlumbingDashboard";
import DeliveryHeadDashboard from "./components/DeliveryHeadDashboard";
import DesignProjects from "./components/design/DesignProjects";
import DrawingRegister from "./components/design/DrawingRegister";

import HRDashboard from "./components/hrms/HRDashboard";
import RecruitmentTracker from "./components/hrms/RecruitmentTracker";
import InterviewApplicationForm from "./components/recruitment/InterviewApplicationForm";
import InterviewFeedbackForm from "./components/recruitment/InterviewFeedbackForm";
import OnboardingHrms from "./components/hrms/OnboardingHrms";
import OfferLettersHrms from "./components/hrms/OfferLettersHrms";
import PayslipGenerationHrms from "./components/hrms/PayslipGenerationHrms";
import MySalaryStructure from "./components/hrms/MySalaryStructure";
import EmployeeSalaryDetail from "./components/hrms/EmployeeSalaryDetail";
import LeaveHrms from "./components/hrms/LeaveHrms";
import PolicyConfigHrms from "./components/hrms/PolicyConfigHrms";
import AttendanceHrms from "./components/hrms/AttendanceHrms";
import AttendanceComplianceHrms from "./components/hrms/AttendanceComplianceHrms";
import BiometricDevicesHrms from "./components/hrms/BiometricDevicesHrms";
import DocumentsHrms from "./components/hrms/DocumentsHrms";
import GrievanceHrms from "./components/hrms/GrievanceHrms";
import MyPayslips from "./components/hrms/MyPayslips";
import CompanyPoliciesHrms from "./components/hrms/CompanyPoliciesHrms";
import AppShell from "./components/shell/AppShell";
import DashboardHome from "./components/shell/DashboardHome";
import CeoDashboard from "./components/CeoDashboard";
import SettingsPage from "./components/shell/SettingsPage";
import TasksPage from "./components/tasks/TasksPage";
import ChannelsPage from "./components/channels/ChannelsPage";
import InboxPage from "./components/InboxPage";
import AuditPage from "./components/AuditPage";
import ReimbursementHrms from "./components/hrms/ReimbursementHrms";

import EmployeeEditPage from "./components/hrms/EmployeeEditPage";
import MyDashboardHrms from "./components/hrms/MyDashboardHrms";
import ExitProcessPage from "./components/hrms/ExitProcessPage";
import ExitOverviewPage from "./components/hrms/ExitOverviewPage";
import AgreementsHrms from "./components/hrms/AgreementsHrms";
import OfferAcceptPage from "./components/hiring/OfferAcceptPage";
import AgreementSignPage from "./components/hiring/AgreementSignPage";
import ExitInterviewPublicPage from "./components/hiring/ExitInterviewPublicPage";
import ITAssetsHrms from "./components/hrms/ITAssetsHrms";
import { getCurrentUser, isHr } from "./utils/auth";

function HrmsEmployeeMaster() {
  return <AdminDashboard initialTab="master" showTabNavigation={false} showMasterActions={isHr(getCurrentUser())} />;
}

export const router = createBrowserRouter([
  { path: "/", Component: Login },

  // Unified app shell (navbar + left sidebar + Copilot panel): dashboard,
  // AI chat, and every HRMS page live here now, all reachable from one
  // consistent sidebar instead of separate full-page dashboards.
  {
    Component: AppShell,
    children: [
      { path: "/dashboard", Component: DashboardHome },
      { path: "/ceo-overview", Component: CeoDashboard },
      { path: "/settings", Component: SettingsPage },
      { path: "/inbox", Component: InboxPage },
      { path: "/audit", Component: AuditPage },
      { path: "/tasks", Component: TasksPage },
      { path: "/chat", Component: Chat },
      { path: "/channels", Component: ChannelsPage },
      { path: "/hrms", Component: HrmsEmployeeMaster },
      { path: "/hrms/employees", Component: HrmsEmployeeMaster },
      { path: "/hrms/reimbursement", Component: ReimbursementHrms },
      { path: "/hrms/employees/:empNo/edit", Component: EmployeeEditPage },
      { path: "/hrms/dashboard", Component: HRDashboard },
      { path: "/hrms/recruitment", Component: RecruitmentTracker },
      { path: "/hrms/recruitment/applications", element: <RecruitmentTracker key="applications" /> },
      { path: "/hrms/recruitment/feedback", element: <RecruitmentTracker key="feedback" /> },
      { path: "/hrms/onboarding", Component: OnboardingHrms },
      { path: "/hrms/agreements", Component: AgreementsHrms },
      { path: "/hrms/offer-letters", Component: OfferLettersHrms },
      { path: "/hrms/payroll", Component: PayslipGenerationHrms },
      { path: "/hrms/my-salary", Component: MySalaryStructure },
      { path: "/hrms/my-dashboard", Component: MyDashboardHrms },
      { path: "/hrms/exit", Component: ExitOverviewPage },
      { path: "/hrms/exit/checklist", element: <ExitProcessPage slice="checklist" /> },
      { path: "/hrms/exit/handover", element: <ExitProcessPage slice="handover" /> },
      { path: "/hrms/exit/no-dues", element: <ExitProcessPage slice="noDues" /> },
      { path: "/hrms/exit/settlement", element: <ExitProcessPage slice="settlement" /> },
      { path: "/hrms/exit/interview", element: <ExitProcessPage slice="exitInterview" /> },
      { path: "/hrms/it-assets", Component: ITAssetsHrms },
      { path: "/hrms/employees/:empNo/salary", Component: EmployeeSalaryDetail },
      { path: "/hrms/leave", Component: LeaveHrms },
      { path: "/hrms/policy", Component: PolicyConfigHrms },
      { path: "/hrms/attendance", Component: AttendanceHrms },
      { path: "/hrms/attendance/compliance", Component: AttendanceComplianceHrms },
      { path: "/hrms/attendance/biometric", Component: BiometricDevicesHrms },
      { path: "/hrms/documents", Component: DocumentsHrms },
      { path: "/hrms/grievance", Component: GrievanceHrms },
      { path: "/hrms/my-payslips", Component: MyPayslips },
      { path: "/hrms/company-policies", Component: CompanyPoliciesHrms },
      { path: "/mechanical-dashboard", Component: MechanicalDashboard },
      { path: "/electrical-dashboard", Component: ElectricalDashboard },
      { path: "/plumbing-dashboard", Component: PlumbingDashboard },
      { path: "/architecture-dashboard", Component: ArchitectureDashboard },
      { path: "/structural-dashboard", Component: StructuralDashboard },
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
  { path: "/employee/:id", Component: EmployeeProfile },
  { path: "/candidate-portal", Component: CandidatePortal },
  // Recruitment - candidate / interviewer token forms
  { path: "/interview-application", Component: InterviewApplicationForm },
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
]);
