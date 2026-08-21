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
import ArchitectureDashboard from "./components/ArchitectureDashboard";
import MechanicalDashboard from "./components/MechanicalDashboard";
import ElectricalDashboard from "./components/ElectricalDashboard";
import PlumbingDashboard from "./components/PlumbingDashboard";
import DeliveryHeadDashboard from "./components/DeliveryHeadDashboard";
import EmployeeMasterList from "./components/hrms/EmployeeMasterList";
import OnboardingHrms from "./components/hrms/OnboardingHrms";
import OfferLettersHrms from "./components/hrms/OfferLettersHrms";
import PayslipGenerationHrms from "./components/hrms/PayslipGenerationHrms";
import MySalaryStructure from "./components/hrms/MySalaryStructure";
import EmployeeSalaryDetail from "./components/hrms/EmployeeSalaryDetail";
import LeaveHrms from "./components/hrms/LeaveHrms";
import PolicyConfigHrms from "./components/hrms/PolicyConfigHrms";
import AttendanceHrms from "./components/hrms/AttendanceHrms";
import DocumentsHrms from "./components/hrms/DocumentsHrms";
import GrievanceHrms from "./components/hrms/GrievanceHrms";

export const router = createBrowserRouter([
  { path: "/", Component: Login },
  { path: "/delivery-head-dashboard", Component: DeliveryHeadDashboard },

  { path: "/chat", Component: Chat },
  { path: "/admin-dashboard", Component: AdminDashboard },
  { path: "/asset-management", Component: AssetManagementForm },
  { path: "/asset-profile/:employeeId", Component: AssetProfile },
  { path: "/vendor-profile/:recordId", Component: VendorAssetProfile },
  { path: "/employee/:id", Component: EmployeeProfile },
  { path: "/candidate-portal", Component: CandidatePortal },
  // Export Vendor Onboarding
  { path: "/export/vendor-registration", Component: ExportVendorRegistrationForm },
  { path: "/export-vendor-registration", Component: ExportVendorRegistrationForm },
  // Export Inquiry — vendor-facing form (token-based Ocean Freight)
  { path: "/export/inquiry-form", Component: ExportInquiryForms },
  // Export Inquiry — package-based multi-form portal
  { path: "/export/inquiry", Component: ExportInquiryFormPage },
  // Export Dashboard (EXIM team)
  { path: "/export-dashboard", Component: ExportDashboard },
  // Admin HR forms
  { path: "/esi-form", Component: ESIForm1 },
  { path: "/epf-form", Component: EPFDeclarationForm },
  { path: "/nomination-form", Component: EPFForm2 },
  // Procurement / Vendor management
  { path: "/vendor-management", Component: ProcurementDashboard },
  { path: "/procurement-dashboard", Component: ProcurementDashboard },
  { path: "/pmg-dashboard", Component: PMGDashboard },
  { path: "/vendor-registration", Component: VendorRegistrationPage },
  { path: "/vendor-registration-success", Component: VendorRegistrationSuccess },
  // Structural Engineering Department
  { path: "/structural-dashboard", Component: StructuralDashboard },
  // Finance & Accounts Department
  { path: "/finance-dashboard", Component: FinanceDashboard },
  // Architectural Department
  { path: "/architecture-dashboard", Component: ArchitectureDashboard },
  // Mechanical Department
  { path: "/mechanical-dashboard", Component: MechanicalDashboard },
  // Electrical Department
  { path: "/electrical-dashboard", Component: ElectricalDashboard },
  // Plumbing & FF Department
  { path: "/plumbing-dashboard", Component: PlumbingDashboard },
  // HR System (HRMS) — reachable from both the HR/Admin side and the
  // Employee side; role-based access is enforced server-side per endpoint.
  { path: "/hrms", Component: EmployeeMasterList },
  { path: "/hrms/employees", Component: EmployeeMasterList },
  { path: "/hrms/onboarding", Component: OnboardingHrms },
  { path: "/hrms/offer-letters", Component: OfferLettersHrms },
  { path: "/hrms/payroll", Component: PayslipGenerationHrms },
  { path: "/hrms/my-salary", Component: MySalaryStructure },
  { path: "/hrms/employees/:empNo/salary", Component: EmployeeSalaryDetail },
  { path: "/hrms/leave", Component: LeaveHrms },
  { path: "/hrms/policy", Component: PolicyConfigHrms },
  { path: "/hrms/attendance", Component: AttendanceHrms },
  { path: "/hrms/documents", Component: DocumentsHrms },
  { path: "/hrms/grievance", Component: GrievanceHrms },
]);

