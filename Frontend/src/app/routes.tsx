import { createBrowserRouter } from "react-router";
import Login from "./components/Login";
import Chat from "./components/chat";
import EmployeeProfile from "./components/EmployeeProfile";
import ProcurementDashboard from "./components/VendorManagementDashboard";
import VendorRegistrationPage from "./components/VendorRegistrationPage";
import AdminDashboard from "./components/AdminDashboard";
import AssetManagementForm from "./components/AssetManagementForm";
import AssetProfile from "./components/AssetProfile";
import CandidatePortal from "./components/CandidatePortal";
import ESIForm1 from "./components/ESIForm1";
import EPFDeclarationForm from "./components/EPFDeclarationForm";
import EPFForm2 from "./components/NominationandDeclarationForm";
import VendorRegistrationSuccess from "./components/VendorRegistrationSuccess";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Login,
  },
  {
    path: "/chat",
    Component: Chat,
  },
  {
    path: "/vendor-management",
    Component: ProcurementDashboard,
  },
  {
    path: "/procurement-dashboard",
    Component: ProcurementDashboard,
  },
  {
    path: "/admin-dashboard",
    Component: AdminDashboard,
  },
  {
    path: "/asset-management",
    Component: AssetManagementForm,
  },
  {
    path: "/asset-profile/:employeeId",
    Component: AssetProfile,
  },
  {
    path: "/employee/:id",
    Component: EmployeeProfile,
  },
  {
    path: "/candidate-portal",
    Component: CandidatePortal,
  },
  {
    path: "/esi-form",
    Component: ESIForm1,
  },
  {
    path: "/epf-form",
    Component: EPFDeclarationForm,
  },
  {
    path: "/nomination-form",
    Component: EPFForm2,
  },
  {
    path: "/vendor-registration",
    Component: VendorRegistrationPage,
  },
  {
    path: "/vendor-registration-success",
    Component: VendorRegistrationSuccess,
  },
]);
