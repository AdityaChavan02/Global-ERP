import { createBrowserRouter } from "react-router";
import Login from "./components/Login";
import Chat from "./components/chat";

import EmployeeProfile from "./components/EmployeeProfile";
import AdminDashboard from "./components/AdminDashboard";
import AssetManagementForm from "./components/AssetManagementForm";
import AssetProfile from "./components/AssetProfile";
import VendorAssetProfile from "./components/VendorAssetProfile";

import CandidatePortal from "./components/CandidatePortal";
import ExportInquiryForm from "./components/ExportInquiryForm";
import ExportInquiryDashboard from "./components/ExportInquiryDashboard";
import ESIForm1 from "./components/ESIForm1";
import EPFDeclarationForm from "./components/EPFDeclarationForm";
import EPFForm2 from "./components/NominationandDeclarationForm";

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
        path: "/vendor-profile/:recordId",
        Component: VendorAssetProfile,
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
        path: "/export-inquiry-form",
        Component: ExportInquiryForm,
    },
    {
        path: "/export-dashboard",
        Component: ExportInquiryDashboard,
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
]);

