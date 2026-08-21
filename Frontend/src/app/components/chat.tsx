import React, { useState, useRef, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router";
import {
  LogOut,
  User,
  Plus,
  Search,
  PenSquare,
  ArrowUp,
  Paperclip,
  X,
  Menu,
  HelpCircle,
  Sparkles,
  Upload,
  Trash2,
  LayoutDashboard,
  Users
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ThemeToggle from "../../theme/ThemeToggle";
import { useTheme } from "../../theme/use-theme";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import * as Switch from "@radix-ui/react-switch";
import logo from "../../imports/image-1.png";
import logoDark from "../../imports/Image-11.png";
import OnboardingFormModal from "./OnboardingFormModal";
import DiagramRenderer from "./DiagramRenderer";
import TableExportMenu from "./TableExportMenu";
import OfferLetterForm from "./OfferLetterForm";
import OfferLetterOutput from "./OfferLetterOutput";
import RelievingForm from "./RelievingForm";
import RelievingOutput from "./RelievingOutput";
import { getPersonalization, updatePersonalization } from "@/app/services/userApi";
import { createChatSession, getUserChatSessions, addMessage } from "@/app/services/chatApi";
import { queryEmployeeData, type EmployeeQueryResult } from "@/app/services/employeeQueryApi";
import { uploadDocumentToRAG, queryRAG, checkRAGHealth } from "@/app/services/ragApi";

// ─── Types & Minimal Configs ─────────────────────────────────────────────────

export interface TableData {
  headers: string[];
  rows: string[][];
  rawRows?: unknown[][];
}

export interface ResumeCard {
  name: string;
  role: string;
  exp: string;
  status: "Shortlisted" | "Rejected" | "Under Review";
  dept: string;
  level?: string;
  initials?: string;
  skills?: string[];
}

export interface Message {
  id: number;
  text: string;
  sender: "user" | "bot";
  timestamp: Date;
  tableData?: TableData;
  diagramType?: "nbc-door-elevation" | "nbc-staircase-section" | "midc-setback-plan" | "nbc-room-layout" | "nbc-window-elevation" | "midc-industrial-layout";
  resumeCards?: ResumeCard[];
  showPortalLinks?: boolean;
  showExportDashboardButton?: boolean;
  employeeTable?: boolean; // Flag to indicate employee table with clickable names
  showVendorManagementButton?: boolean; // Flag to show vendor management dashboard button
}

export interface ChatHistory {
  id: number;
  title: string;
  messages: Message[];
  timestamp: Date;
}


interface ExamplePrompt {
  label: string;
  prompt: string;
}

// ─── Departments ─────────────────────────────────────────────────────────────

const departments = [
  "Architecture",
  "Structural",
  "Mechanical",
  "Electrical",
  "Plumbing",
  "HR",
  "Finance",
  "Accounting",
  "Procurement",
  "Export",
  "PMG",
  "Construction",
  "Artificial Intelligence",

];

export const departmentIdMap: Record<string, string> = {
  "dept-architecture": "Architecture",
  "dept-structural": "Structural",
  "dept-mechanical": "Mechanical",
  "dept-electrical": "Electrical",
  "dept-plumbing": "Plumbing",
  "dept-hr": "HR",
  "dept-admin": "Admin",
  "dept-fin": "Finance",
  "dept-finance": "Finance",
  "dept-accounting": "Accounting",
  "dept-procurement": "Procurement",
  "dept-export": "Export",
  "dept-pmg": "PMG",
  "dept-construction": "Construction",
  "dept-ai": "Artificial Intelligence",

};

// ─── Resume Data ─────────────────────────────────────────────────────────────

const resumeData: ResumeCard[] = [
  { name: "Arjun Mehta", initials: "AM", dept: "Architecture", exp: "4 Years", level: "Mid-Level", skills: ["AutoCAD", "Revit", "SketchUp"], status: "Shortlisted", role: "Candidate" },
  { name: "Priya Nair", initials: "PN", dept: "Structural", exp: "2 Years", level: "Junior", skills: ["STAAD Pro", "AutoCAD", "MS Project"], status: "Under Review", role: "Candidate" },
  { name: "Rahul Deshmukh", initials: "RD", dept: "Electrical", exp: "7 Years", level: "Senior", skills: ["ETAP", "Dialux", "AutoCAD Elec."], status: "Shortlisted", role: "Candidate" },
  { name: "Sneha Kulkarni", initials: "SK", dept: "HR", exp: "3 Years", level: "Mid-Level", skills: ["HRMS", "Payroll", "Recruitment"], status: "Rejected", role: "Candidate" },
  { name: "Karan Shah", initials: "KS", dept: "Mechanical", exp: "1 Year", level: "Junior", skills: ["AutoCAD", "HVAC Design", "Revit MEP"], status: "Under Review", role: "Candidate" },
  { name: "Divya Iyer", initials: "DI", dept: "Artificial Intelligence", exp: "5 Years", level: "Senior", skills: ["Python", "TensorFlow", "LangChain"], status: "Shortlisted", role: "Candidate" },
  { name: "Mohit Verma", initials: "MV", dept: "Procurement", exp: "6 Years", level: "Senior", skills: ["SAP MM", "Vendor Mgmt", "RFQ"], status: "Under Review", role: "Candidate" },
  { name: "Fatima Sheikh", initials: "FS", dept: "Export", exp: "< 1 Year", level: "Fresher", skills: ["IEC", "DGFT", "Tally ERP"], status: "Under Review", role: "Candidate" },
  { name: "Rohan Pillai", initials: "RP", dept: "Architecture", exp: "6 Years", level: "Senior", skills: ["Revit", "BIM", "Navisworks"], status: "Shortlisted", role: "Candidate" },
  { name: "Ananya Joshi", initials: "AJ", dept: "HR", exp: "1 Year", level: "Junior", skills: ["Onboarding", "HRMS", "Excel"], status: "Under Review", role: "Candidate" },
  { name: "Vikram Tiwari", initials: "VT", dept: "Structural", exp: "8 Years", level: "Senior", skills: ["ETABS", "SAP2000", "AutoCAD"], status: "Shortlisted", role: "Candidate" },
  { name: "Meera Nambiar", initials: "MN", dept: "Mechanical", exp: "4 Years", level: "Mid-Level", skills: ["HVAC", "Revit MEP", "AutoCAD"], status: "Shortlisted", role: "Candidate" },
];

// ─── Department-specific example prompts ─────────────────────────────────────

export const departmentPrompts: Record<string, ExamplePrompt[]> = {
  HR: [
    { label: "Team Structure", prompt: "Show me the HR team structure and roles" },
    { label: "Resumes for Arch", prompt: "How many resumes do we have for Architecture?" },
    { label: "Shortlisted", prompt: "Who is shortlisted so far?" },
  ],
  Architecture: [
    { label: "Concept Drawings", prompt: "Show architectural concept drawings and elevation plans" },
    { label: "BIM Models", prompt: "List active BIM LOD 300/400 models" },
    { label: "Door & Room Layout", prompt: "Show room layout and door elevation diagram" },
    { label: "Design Specs", prompt: "Show facade and interior specification details" },
  ],
  Architectural: [
    { label: "Concept Drawings", prompt: "Show architectural concept drawings and elevation plans" },
    { label: "BIM Models", prompt: "List active BIM LOD 300/400 models" },
    { label: "Design Specs", prompt: "Show facade and interior specification details" },
  ],
  Mechanical: [
    { label: "HVAC Systems", prompt: "List active HVAC cooling and VRF systems" },
    { label: "Equipment Register", prompt: "Show chiller, AHU and cooling tower equipment" },
    { label: "Energy Efficiency", prompt: "Show mechanical plant energy efficiency metrics" },
    { label: "Duct Inspections", prompt: "List ductwork and ventilation inspection logs" },
  ],
  Electrical: [
    { label: "Substation Status", prompt: "Show substation transformer capacities and ratings" },
    { label: "SLD Drawings", prompt: "List single line diagrams (SLD) and revision history" },
    { label: "Power Factor", prompt: "Show power factor and APFC capacitor status" },
    { label: "Cable Schedule", prompt: "Show HT/LT cable schedules and ratings" },
  ],
  Plumbing: [
    { label: "Piping Networks", prompt: "Show potable water supply and STP plant capacity" },
    { label: "Firefighting Systems", prompt: "List wet riser, hydrant and sprinkler readiness" },
    { label: "Hydro-Test Logs", prompt: "Show piping pressure and hydro-test results" },
    { label: "Drainage Status", prompt: "Show storm water and sewage drainage plans" },
  ],
  "Plumbing & FF": [
    { label: "Piping Networks", prompt: "Show potable water supply and STP plant capacity" },
    { label: "Firefighting Systems", prompt: "List wet riser, hydrant and sprinkler readiness" },
    { label: "Hydro-Test Logs", prompt: "Show piping pressure and hydro-test results" },
  ],
  Finance: [
    { label: "Budget Summary", prompt: "Show departmental budget summary" },
    { label: "Expenses by Category", prompt: "List monthly expenses by category" },
    { label: "Cash Flow", prompt: "Show quarterly cash flow overview" },
    { label: "Invoice Status", prompt: "List outstanding invoices and due dates" },
  ],
  Accounting: [
    { label: "Ledger Summary", prompt: "Show general ledger summary by account" },
    { label: "Payroll Breakdown", prompt: "Show payroll breakdown by department" },
    { label: "Tax Obligations", prompt: "List upcoming tax deadlines and amounts" },
    { label: "Reconciliation Status", prompt: "Show account reconciliation status" },
  ],
  Procurement: [
    { label: "Vendor List", prompt: "Fetch vendor list as per category" },
    { label: "Vendor Management", prompt: "Show procurement dashboard" },
    { label: "Procurement Dashboard", prompt: "Open procurement dashboard" },
    { label: "Monthly RFQs", prompt: "Show RFQ mailed in month" },
    { label: "Weekly RFQs", prompt: "Show RFQ mailed in week" },
    { label: "Savings Report", prompt: "Show procurement savings by category" },
  ],
  Export: [
    { label: "Official Portals", prompt: "Show export portal list" },
    { label: "Active Shipments", prompt: "Show active shipments and delivery status" },
    { label: "RoDTEP Rates", prompt: "Show RoDTEP rates for export" },
    { label: "Country Export Stats", prompt: "Show country wise export statistics" },
  ],
  PMG: [
    { label: "Vendor List", prompt: "Fetch vendor list as per category" },
    { label: "Monthly RFQs", prompt: "Show RFQ mailed in month" },
    { label: "Weekly RFQs", prompt: "Show RFQ mailed in week" },
    { label: "Project Status", prompt: "List current project statuses and timelines" },
  ],
  Construction: [
    { label: "Site Management", prompt: "Show site management team and roles" },
    { label: "Construction Schedule", prompt: "List construction schedule and milestones" },
    { label: "Material Tracking", prompt: "Show material tracking and inventory" },
    { label: "Safety Compliance", prompt: "Show safety compliance and incident reports" },
  ],
  "Artificial Intelligence": [
    { label: "AI Team", prompt: "Show AI team members and specializations" },
    { label: "AI Projects", prompt: "List current AI projects and leads" },
    { label: "Data Management", prompt: "Show data management and storage" },
    { label: "Model Training", prompt: "Show AI model training and performance" },
  ],

};

// ─── Hardcoded bot responses ──────────────────────────────────────────────────

const predefinedResponses: Record<string, { intro: string; tableData: TableData }> = {
  "Show me the HR team structure and roles": {
    intro: "Here is the current HR department team structure including all members, their roles, levels, and primary responsibilities:",
    tableData: {
      headers: ["Name", "Role", "Level", "Responsibilities", "Email"],
      rows: [
        ["Sarah Johnson", "HR Manager", "Senior", "Recruitment, Policy, Compliance", "s.johnson@company.com"],
        ["Ahmed Al-Rashid", "HR Business Partner", "Mid", "Employee Relations, Strategy", "a.rashid@company.com"],
        ["Maria Santos", "Talent Acquisition Lead", "Mid", "Sourcing, Interviews, Offers", "m.santos@company.com"],
        ["David Chen", "HR Coordinator", "Junior", "Onboarding, Document Control", "d.chen@company.com"],
        ["Fatima Al-Zahra", "Payroll Specialist", "Mid", "Payroll Processing, Benefits", "f.alzahra@company.com"],
        ["Lina Hassan", "Training & Dev. Officer", "Junior", "L&D Programs, Inductions", "l.hassan@company.com"],
      ],
    },
  },
  "Show headcount breakdown by seniority level": {
    intro: "Below is the headcount breakdown across all departments by seniority level as of the current reporting period:",
    tableData: {
      headers: ["Department", "Senior", "Mid-Level", "Junior", "Intern", "Total"],
      rows: [
        ["Architecture", "4", "6", "5", "2", "17"],
        ["Structural", "3", "5", "4", "1", "13"],
        ["Mechanical", "2", "4", "6", "2", "14"],
        ["Electrical", "2", "4", "6", "2", "14"],
        ["Plumbing", "2", "4", "6", "2", "14"],
        ["HR", "1", "3", "2", "0", "6"],
        ["Finance", "2", "3", "2", "1", "8"],
        ["Accounting", "1", "2", "3", "0", "6"],
        ["Procurement", "2", "3", "2", "1", "8"],
        ["Export", "1", "2", "2", "0", "5"],
        ["PMC", "2", "3", "2", "1", "8"],
        ["Construction", "2", "3", "2", "1", "8"],
        ["Admin", "2", "3", "2", "1", "8"],
        ["Artificial Intelligence", "2", "3", "2", "1", "8"],
        ["Total", "16", "28", "26", "7", "77"],
      ],
    },
  },
  "List current open positions and candidates": {
    intro: "Here are the currently open positions along with the number of candidates in the pipeline:",
    tableData: {
      headers: ["Position", "Department", "Level", "Candidates", "Status", "Target Start"],
      rows: [
        ["Senior Architect", "Architecture", "Senior", "8", "Final Interview", "Jun 2026"],
        ["BIM Coordinator", "Architecture", "Mid", "5", "Technical Test", "Jul 2026"],
        ["Structural Engineer", "Structural", "Mid", "12", "Screening", "Jun 2026"],
        ["MEP Designer", "Mechanical", "Junior", "9", "HR Interview", "May 2026"],
        ["Procurement Officer", "Procurement", "Junior", "6", "Offer Stage", "May 2026"],
      ],
    },
  },
  "Show monthly attendance summary": {
    intro: "Monthly attendance summary for April 2026 across departments:",
    tableData: {
      headers: ["Department", "Working Days", "Avg Attendance %", "Late Arrivals", "Absences", "Remote Days"],
      rows: [
        ["Architecture", "22", "96%", "3", "2", "44"],
        ["Structural", "22", "94%", "5", "3", "26"],
        ["Mechanical", "22", "97%", "2", "1", "28"],
        ["HR", "22", "99%", "1", "0", "12"],
        ["Finance", "22", "98%", "2", "1", "16"],
        ["Accounting", "22", "95%", "4", "2", "12"],
        ["Procurement", "22", "96%", "3", "2", "16"],
        ["Export", "22", "93%", "6", "3", "10"],
      ],
    },
  },
  "Show AI team members and specializations": {
    intro: "Here is the current Artificial Intelligence vertical team at Company:",
    tableData: {
      headers: ["Name", "Role", "Level", "Specialization", "Email"],
      rows: [
        ["Aditya Chavan", "AI Engineer", "Lead", "AI / ML Development", "aditya.c@company.ai"],
        ["contributor Kumar", "AI Intern", "Intern", "AI / ML Development", "contributor@company.ai"],
        ["Siddharth Jana", "AI Intern", "Intern", "AI / ML Development", "sidhart.j@company.ai"],
        ["contributor Raj", "AI Intern", "Intern", "AI / ML Development", "contributor@company.ai"],
      ],
    },
  },
};

// ─── Generic fallback tables by department ────────────────────────────────────

const genericFallback: Record<string, { intro: string; tableData: TableData }> = {
  Architecture: {
    intro: "I can help you query NBC 2016 and MIDC building code data. Here are the available data topics:",
    tableData: {
      headers: ["Query Topic", "Example Prompt", "Data Source"],
      rows: [
        ["Door Size Requirements", "Show NBC door size requirements", "NBC 2016, Part-3"],
        ["Window & Ventilation Specs", "Show NBC window and ventilation specifications", "NBC 2016, Part-3, Cl. 4.3"],
        ["Minimum Room Sizes", "Show NBC minimum room size requirements", "NBC 2016, Part-3, Cl. 4.1"],
        ["Staircase Design", "Show NBC staircase specifications", "NBC 2016, Part-3, Cl. 4.9"],
        ["MIDC Industrial Doors", "Show MIDC industrial door standards", "MIDC Design Manual / Factory Act"],
        ["MIDC Window & Ventilation", "Show MIDC industrial window and ventilation requirements", "MIDC DCR / Factory Act 1948"],
        ["MIDC Setbacks & Plot Rules", "Show MIDC setback and plot coverage rules", "MIDC DCR"],
        ["Structural Load Table", "Show structural load requirements as per IS 875", "IS 875 / IS 1893:2016"],
      ],
    },
  },
  Structural: {
    intro: "I can help you query structural codes and MIDC/NBC regulations. Here are the available data topics:",
    tableData: {
      headers: ["Query Topic", "Example Prompt", "Data Source"],
      rows: [
        ["Staircase Specifications", "Show NBC staircase specifications", "NBC 2016, Part-3, Cl. 4.9"],
        ["Structural Load Requirements", "Show structural load requirements as per IS 875", "IS 875 Part 1-3 / IS 1893:2016"],
        ["MIDC Setbacks & Plot Coverage", "Show MIDC setback and plot coverage rules", "MIDC DCR"],
        ["MIDC Industrial Doors", "Show MIDC industrial door standards", "MIDC Design Manual / Factory Act"],
        ["MIDC Window & Ventilation", "Show MIDC industrial window and ventilation requirements", "MIDC DCR / Factory Act 1948"],
        ["NBC Door Sizes", "Show NBC door size requirements", "NBC 2016, Part-3"],
        ["NBC Window Specs", "Show NBC window and ventilation specifications", "NBC 2016, Part-3, Cl. 4.3"],
        ["NBC Room Sizes", "Show NBC minimum room size requirements", "NBC 2016, Part-3, Cl. 4.1"],
      ],
    },
  },
  HR: {
    intro: "Here is a general summary related to your HR query:",
    tableData: {
      headers: ["Item", "Details"],
      rows: [
        ["Department", "Human Resources"],
        ["Team Size", "6 members"],
        ["Open Positions", "5 roles"],
        ["Pending Onboarding", "2 new hires"],
      ],
    },
  },
  Export: {
    intro: "I can help you with export intelligence. Here are the available query topics for the Export department:",
    tableData: {
      headers: ["Query Topic", "Example Prompt", "Data Source"],
      rows: [
        ["FTA / Trade Agreements", "Give me the list of FTA agreements India has", "DGFT / Ministry of Commerce"],
        ["Active Shipments", "Show active shipments and delivery status", "Internal Logistics Data"],
        ["HS Code Lookup", "Show HS code list for construction materials", "Customs Tariff / DGFT"],
        ["Export Compliance Docs", "Show export compliance checklist for UAE", "DGFT / ICEGATE / Factory Act"],
        ["Duty Rates", "Show HS code list for construction materials", "Customs Tariff India"],
        ["Shipment Documents", "Show export compliance checklist", "DGFT / Shipping Line"],
      ],
    },
  },
  Finance: {
    intro: "I can help you query departmental budgets, outstanding invoices, expenses, and tax compliance. Here are the available topics for the Finance department:",
    tableData: {
      headers: ["Query Topic", "Example Prompt", "Data Source"],
      rows: [
        ["Departmental Budgets", "Show departmental budget summary", "Finance Control System"],
        ["Expenses by Category", "List monthly expenses by category", "Accounts Ledger"],
        ["Outstanding Invoices", "List outstanding invoices and due dates", "Accounts Receivable"],
        ["Accounts Payable", "Show pending vendor bills and due dates", "Accounts Payable"],
        ["Tax Compliance & Returns", "Show tax compliance and GST status", "Tax & GST Records"],
        ["Financial Dashboard", "Open Finance Dashboard", "Finance Control Centre"],
      ],
    },
  },
};

// ─── NBC & MIDC Building Code Data ───────────────────────────────────────────

const nbcDoorData = {
  headers: ["Sr", "Space / Room Type", "Min Clear Width (mm)", "Min Height (mm)", "NBC Reference", "Notes"],
  rows: [
    ["1", "Main Entrance Door", "1000", "2100", "NBC 2016, Part-3, Cl. 4.2", "Residential & Commercial"],
    ["2", "Internal Room Door (Bedroom / Living)", "900", "2100", "NBC 2016, Part-3, Cl. 4.2", "All habitable rooms"],
    ["3", "Kitchen Door", "800", "2100", "NBC 2016, Part-3, Cl. 4.2", "Min for functional use"],
    ["4", "Bathroom Door", "700", "2000", "NBC 2016, Part-3, Cl. 4.2", "Attached bath"],
    ["5", "WC / Toilet Door (Separate)", "600", "2000", "NBC 2016, Part-3, Cl. 4.2", "Independent WC only"],
    ["6", "Balcony / Terrace Access Door", "900", "2100", "NBC 2016, Part-3", "Sliding or swing type"],
    ["7", "Emergency / Fire Exit Door", "1000", "2100", "NBC 2016, Part-4, Cl. 4.0", "Fire safety mandatory"],
    ["8", "Accessible Door for PwD", "900", "2100", "NBC 2016, Part-3, Annex A", "Level threshold, no step"],
    ["9", "Staircase Landing Door", "1000", "2100", "NBC 2016, Part-3, Cl. 4.9", "Per floor access"],
    ["10", "Utility / Store Room Door", "750", "2000", "NBC 2016, Part-3", "Minimum acceptable"],
    ["11", "Lift / Elevator Lobby Door", "900", "2100", "NBC 2016, Part-3", "Auto door min 800 clear"],
    ["12", "Common Corridor / Lobby Door", "1000", "2100", "NBC 2016, Part-3, Cl. 4.5", "High-rise mandatory 1200"],
  ],
};

const nbcWindowData = {
  headers: ["Sr", "Room Type", "Min Light Area (% of Floor)", "Min Ventilation (% of Floor)", "Min Sill Height (mm)", "NBC Reference / Notes"],
  rows: [
    ["1", "Living Room / Drawing Room", "10%", "5%", "900", "NBC 2016, Part-3, Cl. 4.3.1"],
    ["2", "Master Bedroom", "10%", "5%", "900", "NBC 2016, Part-3, Cl. 4.3.1"],
    ["3", "Secondary Bedroom", "10%", "5%", "900", "NBC 2016, Part-3, Cl. 4.3.1"],
    ["4", "Kitchen", "10%", "5%", "1050", "Counter height sill; exhaust fan required"],
    ["5", "Bathroom (Attached)", "5%", "2.5%", "1350", "Min 0.3 sqm openable area; NBC Cl. 4.3.3"],
    ["6", "WC / Toilet (Separate)", "5%", "2.5%", "1500", "Min 0.3 sqm openable; exhaust fan alternative"],
    ["7", "Common Corridor / Lobby", "5%", "2.5%", "1200", "Open-to-sky portion considered"],
    ["8", "Staircase Enclosure", "5%", "2.5%", "Varies per landing", "One window per landing min"],
    ["9", "Basement (Habitable)", "Artificial Light", "Mechanical Ventilation", "N/A", "Natural light not counted; NBC Cl. 4.3.5"],
    ["10", "Pooja Room / Store", "No Minimum", "No Minimum", "—", "Not a habitable room"],
    ["11", "Study / Home Office", "10%", "5%", "900", "Treated as habitable room"],
    ["12", "Dining Room", "10%", "5%", "900", "NBC 2016, Part-3, Cl. 4.3.1"],
  ],
};

const nbcRoomSizeData = {
  headers: ["Sr", "Room Type", "Min Floor Area (sqm)", "Min Width (m)", "Min Clear Height (m)", "NBC Reference"],
  rows: [
    ["1", "Living / Drawing Room", "9.5", "3.0", "2.75", "NBC 2016, Part-3, Cl. 4.1"],
    ["2", "Master Bedroom", "9.5", "3.0", "2.75", "NBC 2016, Part-3, Cl. 4.1"],
    ["3", "Secondary Bedroom", "7.5", "2.4", "2.75", "NBC 2016, Part-3, Cl. 4.1"],
    ["4", "Kitchen", "4.5", "1.8", "2.75", "NBC 2016, Part-3, Cl. 4.1"],
    ["5", "Bathroom (Attached)", "1.8", "1.2", "2.1", "NBC 2016, Part-3, Cl. 4.1"],
    ["6", "WC / Toilet (Separate)", "Min 1.1×1.2 m", "1.1", "2.1", "NBC 2016, Part-3, Cl. 4.1"],
    ["7", "Dining Room", "9.5", "2.4", "2.75", "NBC 2016, Part-3, Cl. 4.1"],
    ["8", "Corridor / Passage (Internal)", "—", "0.9 min", "2.1", "NBC 2016, Part-3, Cl. 4.5"],
    ["9", "Common Staircase Width", "—", "1.0 min (Residential)", "2.2 headroom", "NBC 2016, Part-3, Cl. 4.9"],
    ["10", "Pooja Room / Store", "No minimum", "0.9 min", "2.1", "Non-habitable; no area clause"],
  ],
};

const nbcStaircaseData = {
  headers: ["Sr", "Parameter", "Residential", "Commercial / Public", "Industrial", "Code Reference"],
  rows: [
    ["1", "Minimum Width (clear)", "1000 mm", "1500 mm", "1000 mm", "NBC 2016, Part-3, Cl. 4.9"],
    ["2", "Maximum Riser Height", "190 mm", "150 mm", "190 mm", "NBC 2016, Cl. 4.9.3"],
    ["3", "Minimum Tread Depth", "250 mm", "300 mm", "250 mm", "NBC 2016, Cl. 4.9.3"],
    ["4", "Max Rise per Flight (before landing)", "3.6 m (max ~19 steps)", "3.0 m", "3.6 m", "NBC 2016, Cl. 4.9.4"],
    ["5", "Landing Width (min)", "= stair width", "= stair width", "= stair width", "NBC 2016, Cl. 4.9.5"],
    ["6", "Handrail Height", "900 mm (from nosing)", "900–1000 mm", "900 mm", "NBC 2016, Cl. 4.9.6"],
    ["7", "Headroom Clearance (min)", "2200 mm", "2200 mm", "2200 mm", "NBC 2016, Cl. 4.9.2"],
    ["8", "Max Steps per Flight", "12 steps", "10 steps", "12 steps", "NBC recommendation"],
    ["9", "Baluster / Guard Spacing", "≤ 150 mm", "≤ 150 mm", "≤ 100 mm", "NBC / IS 2016"],
    ["10", "Handrail (both sides required when)", "Width > 1.8 m", "Width > 1.8 m", "Always", "NBC 2016, Cl. 4.9.6"],
  ],
};

const midcIndustrialDoorData = {
  headers: ["Sr", "Door Type", "Min Width", "Min Height", "Applicable Zone", "Reference / Notes"],
  rows: [
    ["1", "Main Entry Gate (Heavy Vehicle)", "4500 mm (4.5 m)", "4500 mm (4.5 m)", "All MIDC Industrial plots", "MIDC Design Manual; for trucks & trailers"],
    ["2", "Pedestrian Entry / Guard Booth", "1000 mm", "2100 mm", "Adjacent to main gate", "Factory Act 1948; separate from vehicle entry"],
    ["3", "Loading / Unloading Bay Door", "3600 mm (3.6 m)", "3600 mm (3.6 m)", "Warehouse, distribution, factory", "MIDC Industrial Guidelines; truck access"],
    ["4", "Emergency Fire Exit Door", "1500 mm", "2100 mm", "Every 30 m of floor length", "Factory Act 1948, Sec 38; outward opening"],
    ["5", "Machine Shop / Heavy Equipment Entry", "3000 mm (3.0 m)", "3500 mm (3.5 m)", "Manufacturing / fabrication zones", "As per machinery dimensions + 600 mm clearance"],
    ["6", "Roller Shutter (Standard Industrial)", "Equipment width + 600 mm min", "Equipment height + 600 mm min", "All production areas", "Customised per machine specs"],
    ["7", "Internal Departmental / Office Door", "1000 mm", "2100 mm", "Office within factory / admin block", "NBC 2016, Part-3"],
    ["8", "Canteen / Welfare Room Entry", "1000 mm", "2100 mm", "Factory welfare block", "Factory Act 1948; min 1 per 150 workers"],
    ["9", "High-Bay Warehouse Door", "Min 5000 mm W", "Min 6000 mm H", "High-bay storage (>12 m height)", "As per forklift & pallet racking requirements"],
    ["10", "Cold Storage / Clean Room Door", "1200 mm", "2400 mm", "Controlled environment zones", "Insulated; auto-seal required"],
  ],
};

const midcWindowVentData = {
  headers: ["Sr", "Building / Room Type", "Min Ventilation Area", "Min Natural Light Area", "Min Opening Size", "Reference / Notes"],
  rows: [
    ["1", "Factory / Manufacturing Floor", "10% of floor area", "10% of floor area", "900 × 1200 mm", "MIDC / Factory Act; skylight counts towards light"],
    ["2", "Warehouse / Storage Area", "5% of floor area", "5% of floor area", "600 × 600 mm", "Mechanical ventilation acceptable"],
    ["3", "Industrial Office / Admin Block", "10% of floor area", "10% of floor area", "900 × 1200 mm", "NBC Part-3 applies for office portions"],
    ["4", "Canteen / Workers Welfare Room", "10% of floor area", "10% of floor area", "900 × 1200 mm", "Factory Act 1948, Sec 42 & 46"],
    ["5", "Generator Room / Utility Shaft", "Mechanical exhaust mandatory", "Artificial light", "Exhaust fan min 2 air changes/hr", "Louvres + forced ventilation required"],
    ["6", "Basement / Underground Storage", "Mechanical ventilation", "Artificial light", "N/A", "Factory Act; no natural ventilation credit"],
    ["7", "Toilet / WC Block (Industrial)", "5% of floor area", "5% of floor area", "Min 0.3 sqm openable", "Factory Act 1948, Sec 19; 1 per 25 workers"],
    ["8", "Paint Shop / Hazardous Area", "Forced ventilation (ATEX zone)", "Artificial light (explosion-proof)", "No standard opening; sealed", "Factory Act & PESO guidelines"],
    ["9", "Laboratory / Quality Control", "Controlled / mechanical", "Artificial (min 500 lux)", "Sealed if clean room", "Specialized HVAC per lab standard"],
    ["10", "Security / Guard Cabin", "Natural ventilation preferred", "2 windows min", "450 × 600 mm min each", "MIDC guideline; 1 on each side"],
  ],
};

const midcSetbackData = {
  headers: ["Sr", "Parameter", "Requirement", "Condition / Notes", "MIDC Reference"],
  rows: [
    ["1", "Front Setback (from road)", "6.0 m minimum", "All industrial plots; increases with wider roads", "MIDC Development Control Regulations"],
    ["2", "Side Setback (each side)", "3.0 m minimum", "May increase based on building height", "MIDC DCR, Cl. 3.2"],
    ["3", "Rear Setback", "3.0 m minimum", "From rear plot boundary", "MIDC DCR, Cl. 3.2"],
    ["4", "Maximum Plot Coverage", "66% of total plot area", "Building footprint ÷ plot area × 100", "MIDC DCR"],
    ["5", "Floor Area Ratio (FAR / FSI)", "1.0 (Standard Industrial)", "Higher FSI possible with MIDC approval", "MIDC Master Plan"],
    ["6", "Minimum Access Road Width", "12.0 m", "Internal MIDC road; 18 m for arterial roads", "MIDC Infrastructure Manual"],
    ["7", "Minimum Plot Size", "500 sqm", "For new industrial allotment", "MIDC Allotment Policy"],
    ["8", "Parking Provision", "1 ECS per 100 sqm of built-up area", "ECS = Equivalent Car Space", "MIDC DCR, Cl. 7.0"],
    ["9", "Green / Landscaping Area", "Min 10% of plot area", "Mandatory; part of plot coverage excluded", "MIDC Environmental Guidelines"],
    ["10", "Fire Fighting Access Road", "Min 6.0 m clear width", "Along at least 2 sides of building", "NBC 2016, Part-4 / MIDC"],
    ["11", "Building Height (Standard Zone)", "Max 15 m (G+3)", "Subject to FAR and fire NOC", "MIDC DCR"],
    ["12", "Transformer / Substation Setback", "3.0 m from building", "From any wall with opening", "MSEDCL / MIDC norms"],
  ],
};

const structuralLoadData = {
  headers: ["Sr", "Load Type", "Residential (kN/m²)", "Commercial / Office (kN/m²)", "Industrial / Factory (kN/m²)", "IS Code Reference"],
  rows: [
    ["1", "Dead Load – RCC Slab (per m thickness)", "25 kN/m³", "25 kN/m³", "25 kN/m³", "IS 875 Part-1"],
    ["2", "Dead Load – Brick Masonry Wall", "20 kN/m³", "20 kN/m³", "20 kN/m³", "IS 875 Part-1"],
    ["3", "Dead Load – Lightweight Block Wall", "10–12 kN/m³", "10–12 kN/m³", "10–12 kN/m³", "IS 875 Part-1"],
    ["4", "Dead Load – Floor Finish (tiles/screed)", "1.0–1.5 kN/m²", "1.0–2.0 kN/m²", "1.5–2.5 kN/m²", "IS 875 Part-1"],
    ["5", "Live Load – Ground Floor / Podium", "3.0 kN/m²", "4.0–5.0 kN/m²", "5.0–10.0 kN/m²", "IS 875 Part-2, Cl. 3.1"],
    ["6", "Live Load – Upper Floors (habitable)", "2.0 kN/m²", "3.0–4.0 kN/m²", "5.0 kN/m²", "IS 875 Part-2, Cl. 3.1"],
    ["7", "Live Load – Flat Accessible Roof", "1.5 kN/m²", "2.0 kN/m²", "2.0 kN/m²", "IS 875 Part-2, Cl. 3.2"],
    ["8", "Live Load – Non-accessible Roof", "0.75 kN/m²", "0.75 kN/m²", "0.75 kN/m²", "IS 875 Part-2, Cl. 3.2"],
    ["9", "Movable Partition / Wall Load", "1.0 kN/m²", "1.0 kN/m²", "1.0 kN/m²", "IS 875 Part-2, Cl. 3.3"],
    ["10", "Wind Load – Basic Speed (Mumbai area)", "44 m/s (Zone III)", "44 m/s (Zone III)", "44 m/s (Zone III)", "IS 875 Part-3"],
    ["11", "Seismic Zone – Mumbai / Navi Mumbai", "Zone III (Z=0.16)", "Zone III (Z=0.16)", "Zone III (Z=0.16)", "IS 1893:2016"],
    ["12", "Water Tank Load (full)", "10.0 kN/m² per m depth", "10.0 kN/m² per m depth", "10.0 kN/m² per m depth", "IS 875 Part-1"],
    ["13", "Staircase / Balcony Live Load", "3.0 kN/m²", "4.0 kN/m²", "4.0 kN/m²", "IS 875 Part-2, Cl. 3.1"],
    ["14", "Soil Bearing Capacity (typical Mumbai)", "100–200 kN/m² (rock)", "100–200 kN/m²", "150–250 kN/m²", "IS 1904 / Geotech report required"],
  ],
};

// ─── Export Department Data ───────────────────────────────────────────────────

const ftaListData = {
  headers: ["#", "Agreement", "Partner Country/Bloc", "Type", "Year", "Status", "Key Benefit"],
  rows: [
    ["1", "India-UAE CEPA", "UAE", "CEPA", "2022", "✅ In Force", "0% duty on 97% goods"],
    ["2", "India-Singapore CECA", "Singapore", "CECA", "2005", "✅ In Force", "Services & investment"],
    ["3", "India-Japan CEPA", "Japan", "CEPA", "2011", "✅ In Force", "Auto, electronics duty cuts"],
    ["4", "India-South Korea CEPA", "South Korea", "CEPA", "2010", "✅ In Force", "Steel, chemicals"],
    ["5", "India-ASEAN FTA", "10 ASEAN Nations", "FTA", "2010", "✅ In Force", "Goods & services"],
    ["6", "India-Sri Lanka FTA", "Sri Lanka", "FTA", "2001", "✅ In Force", "Textile, agriculture"],
    ["7", "India-Malaysia CECA", "Malaysia", "CECA", "2011", "✅ In Force", "Palm oil, electronics"],
    ["8", "India-Bhutan FTA", "Bhutan", "FTA", "2006", "✅ In Force", "Border trade"],
    ["9", "India-Nepal FTA", "Nepal", "FTA", "2009", "✅ In Force", "Border trade"],
    ["10", "India-Afghanistan PTA", "Afghanistan", "PTA", "2003", "✅ In Force", "Limited goods"],
    ["11", "India-Australia ECTA", "Australia", "ECTA", "2022", "✅ In Force", "Minerals, textiles"],
    ["12", "India-UK FTA", "United Kingdom", "FTA", "—", "🔄 Under Negotiation", "Expected 2025-26"],
    ["13", "India-EU FTA", "European Union", "FTA", "—", "🔄 Under Negotiation", "Major trade bloc"],
    ["14", "India-Canada FTA", "Canada", "FTA", "—", "🔄 Under Negotiation", "Services focus"],
    ["15", "India-GCC FTA", "Gulf Cooperation Council", "FTA", "—", "🔄 Under Negotiation", "6 Gulf nations"],
  ],
};

const activeShipmentData = {
  headers: ["Shipment ID", "Destination", "Commodity", "Qty", "Vessel / Mode", "ETD", "ETA", "Status", "Doc Status"],
  rows: [
    ["SHP-2026-001", "Dubai, UAE", "Steel Structures", "45 MT", "MSC Allegra", "05 May 2026", "12 May 2026", "🚢 In Transit", "✅ Complete"],
    ["SHP-2026-002", "Singapore", "MEP Components", "12 MT", "Evergreen Line", "08 May 2026", "18 May 2026", "📦 Loading", "🔄 BL Pending"],
    ["SHP-2026-003", "Nairobi, Kenya", "Construction Materials", "80 MT", "Maersk Vessel", "02 May 2026", "20 May 2026", "🚢 In Transit", "✅ Complete"],
    ["SHP-2026-004", "Colombo, Sri Lanka", "Electrical Panels", "6 MT", "Air Cargo", "10 May 2026", "11 May 2026", "✈️ Booked", "🔄 Packing List Pending"],
    ["SHP-2026-005", "Muscat, Oman", "Plumbing Fixtures", "22 MT", "Road + Sea", "15 May 2026", "25 May 2026", "🗂️ Docs In Progress", "⚠️ Invoice Revision"],
    ["SHP-2026-006", "Dar es Salaam, Tanzania", "HVAC Units", "18 MT", "CMA CGM", "18 May 2026", "05 Jun 2026", "📋 Booking Confirmed", "🔄 Pending"],
  ],
};

const hsCodeData = {
  headers: ["HS Code", "Description", "Basic Customs Duty", "IGST", "Export Duty", "Common Use"],
  rows: [
    ["7308.90", "Steel Structures & Fabricated Parts", "7.5%", "18%", "Nil", "Industrial & building frames"],
    ["7214.20", "Reinforced Steel Bars (TMT / Rebar)", "15%", "18%", "Nil", "RCC construction"],
    ["6910.10", "Ceramic Sanitary Ware (WC, Basins)", "10%", "18%", "Nil", "Plumbing fixtures"],
    ["8544.49", "Electrical Cables & Wires (LT)", "7.5%", "18%", "Nil", "LT power wiring"],
    ["8537.10", "Control Panels & Switchboards (LT)", "7.5%", "18%", "Nil", "LT panels, MCBs"],
    ["8413.70", "Pumps for Liquids (Centrifugal)", "7.5%", "18%", "Nil", "Water supply, firefighting"],
    ["8415.10", "Air Conditioning Machines (Split AC)", "20%", "28%", "Nil", "HVAC units"],
    ["7610.10", "Aluminium Doors, Windows & Frames", "7.5%", "18%", "Nil", "Facade & glazing"],
    ["6908.90", "Ceramic Tiles (Glazed)", "10%", "18%", "Nil", "Flooring & cladding"],
    ["3917.32", "HDPE / PVC Pipes & Fittings", "7.5%", "18%", "Nil", "Plumbing & drainage"],
    ["8471.30", "Portable Computers / Laptops", "Nil", "18%", "Nil", "IT equipment export"],
    ["2523.29", "Portland Cement (Grey)", "12.5%", "28%", "Nil", "Construction"],
  ],
};

const exportComplianceData = {
  headers: ["#", "Document / Requirement", "Applicable For", "Authority", "Status Check", "Notes"],
  rows: [
    ["1", "Commercial Invoice", "All exports", "Exporter", "✅ Mandatory", "GSTIN, IEC, HS Code required"],
    ["2", "Packing List", "All exports", "Exporter", "✅ Mandatory", "Net/gross weight, carton count"],
    ["3", "Bill of Lading / Airway Bill", "Sea/Air shipments", "Shipping Line / Airline", "✅ Mandatory", "Negotiable or non-negotiable"],
    ["4", "Certificate of Origin (CoO)", "FTA shipments (UAE CEPA etc.)", "Export Inspection Council / Chamber", "✅ Mandatory for FTA", "Form-I for UAE CEPA"],
    ["5", "Shipping Bill (SB)", "All exports from India", "ICEGATE / Customs", "✅ Mandatory", "Filed on ICEGATE portal"],
    ["6", "IEC Certificate", "All Indian exporters", "DGFT", "✅ One-time registration", "10-digit code"],
    ["7", "GST LUT / Bond", "Zero-rated GST exports", "GST Portal", "✅ Annual filing", "LUT preferred over bond"],
    ["8", "AD Code Registration", "All exporters", "Bank + Customs", "✅ One-time per port", "For EDPMS compliance"],
    ["9", "RCMC (Registration-cum-Membership)", "EPC-linked exports", "EEPC / CAPEXIL etc.", "⚠️ Recommended", "Needed for MEIS/RoDTEP"],
    ["10", "RoDTEP / MEIS Claim", "Eligible export items", "DGFT / Customs", "✅ File within 1 year of export", "Scheme-based rebate"],
    ["11", "Phytosanitary Certificate", "Agricultural / wood items", "NPPO / Plant Quarantine", "⚠️ If applicable", "For wood packing (ISPM-15)"],
    ["12", "Bank Realisation Certificate (BRC)", "Post-export", "AD Bank / EDPMS", "✅ Within 9 months", "Mandatory for RoDTEP closure"],
  ],
};

const exportPortalsData = {
  headers: ["#", "Portal Name", "Purpose", "URL", "Login Required", "Key Features"],
  rows: [
    ["1", "DGFT (Directorate General of Foreign Trade)", "IEC, Licenses, Schemes", "dgft.gov.in", "✅ Yes", "IEC registration, Export licenses, SION"],
    ["2", "ICEGATE (Indian Customs EDI Gateway)", "Customs clearance, Shipping Bill", "icegate.gov.in", "✅ Yes", "e-Sanchit, Bill of Entry, Shipping Bill filing"],
    ["3", "CBIC Customs Portal", "Duty rates, Notifications", "cbic.gov.in", "❌ No", "Customs tariff, Circulars, Drawback rates"],
    ["4", "RBI FEMA Guidelines", "Foreign exchange compliance", "rbi.org.in", "❌ No", "ECB, ODI, FEMA regulations"],
    ["5", "FIEO (Federation of Indian Export Organisations)", "Export promotion, Policy advocacy", "fieo.org", "⚠️ Membership", "Trade fairs, Export awards, Training"],
    ["6", "CAPEXIL (Chemicals & Allied Export Promotion Council)", "Chemical exports promotion", "capexil.in", "⚠️ Membership", "RCMC, Market intelligence, Events"],
    ["7", "EEPC India (Engineering Export Promotion Council)", "Engineering goods export", "eepcindia.org", "⚠️ Membership", "RCMC, Buyer-seller meets, Statistics"],
    ["8", "APEDA (Agricultural & Processed Food Products Export Dev Authority)", "Agri exports certification", "apeda.gov.in", "✅ Yes", "RCMC, Certifications, Database"],
    ["9", "MPEDA (Marine Products Export Development Authority)", "Marine exports", "mpeda.gov.in", "✅ Yes", "Registration, Quality control, Training"],
    ["10", "India Trade Portal", "One-stop export info", "indiantradeportal.in", "❌ No", "HS codes, Procedures, Country guides"],
    ["11", "UN Comtrade Database", "Global trade statistics", "comtradeplus.un.org", "❌ No", "Trade data by country/commodity"],
    ["12", "ITC Trade Map", "Trade competitiveness", "trademap.org", "⚠️ Free/Premium", "Market analysis, Export potential"],
  ],
};

const rodtepRatesData = {
  headers: ["HS Code", "Product Description", "RoDTEP Rate (%)", "Effective From", "Cap (if any)", "Notes"],
  rows: [
    ["7308.90", "Steel structures & parts", "1.2%", "01 Jan 2021", "₹5 lakh/shipment", "Non-alloy steel"],
    ["7214.20", "Reinforced steel bars (TMT)", "0.9%", "01 Jan 2021", "₹3 lakh/shipment", "Rebar, construction grade"],
    ["6910.10", "Ceramic sanitary ware", "2.1%", "01 Jan 2021", "No cap", "WC, wash basins, urinals"],
    ["8544.49", "Electrical cables & wires", "1.5%", "01 Jan 2021", "₹4 lakh/shipment", "LT cables under 1000V"],
    ["8537.10", "LT control panels & switchboards", "1.8%", "01 Jan 2021", "₹5 lakh/shipment", "For voltage ≤ 1000V"],
    ["8413.70", "Centrifugal pumps", "2.3%", "01 Jan 2021", "No cap", "Submersible, water pumps"],
    ["8415.10", "Split AC units", "1.0%", "01 Jan 2021", "₹2 lakh/shipment", "Window & split type"],
    ["7610.10", "Aluminium doors, windows", "1.7%", "01 Jan 2021", "₹4 lakh/shipment", "Architectural fittings"],
    ["6908.90", "Glazed ceramic tiles", "2.5%", "01 Jan 2021", "No cap", "Porcelain, vitrified tiles"],
    ["3917.32", "HDPE/PVC pipes", "1.4%", "01 Jan 2021", "₹3 lakh/shipment", "Plastic tubes & fittings"],
  ],
};

const countryExportStatsData = {
  headers: ["Country", "Total Exports (FY 2025-26)", "Top 3 Commodities", "YoY Growth", "FTA Available", "Payment Terms"],
  rows: [
    ["UAE", "₹1,240 Cr", "Steel, MEP, Tiles", "+18%", "✅ CEPA (2022)", "LC 60-90 days"],
    ["Saudi Arabia", "₹890 Cr", "Construction Materials, HVAC", "+12%", "❌ Under Negotiation", "LC 90 days"],
    ["USA", "₹760 Cr", "Engineered Products, IT", "+8%", "❌ No", "CAD / LC 120 days"],
    ["Singapore", "₹650 Cr", "MEP Components, Pumps", "+22%", "✅ CECA (2005)", "TT 30 days"],
    ["UK", "₹540 Cr", "Steel Structures, Panels", "+5%", "🔄 Under Negotiation", "LC 60 days"],
    ["Kenya", "₹420 Cr", "Building Materials, Tiles", "+35%", "❌ No", "LC 90-120 days"],
    ["Oman", "₹380 Cr", "Plumbing, Electrical", "+10%", "❌ No", "LC 60-90 days"],
    ["Australia", "₹320 Cr", "MEP Systems, Controls", "+15%", "✅ ECTA (2022)", "TT 45 days"],
    ["Bangladesh", "₹290 Cr", "Electrical Panels, Cables", "+28%", "❌ No", "LC 90 days"],
    ["Tanzania", "₹210 Cr", "Construction Equipment, HVAC", "+40%", "❌ No", "LC 120 days"],
  ],
};

const exportIncentivesData = {
  headers: ["Scheme Name", "Type", "Benefit", "Eligibility", "Authority", "How to Apply"],
  rows: [
    ["RoDTEP (Remission of Duties and Taxes on Exported Products)", "Duty Remission", "0.5% to 4.3% of FOB", "All exporters (select HS codes)", "DGFT / Customs", "Auto-credit in Shipping Bill"],
    ["Advance Authorisation Scheme", "Duty-free import", "Customs duty exemption on raw materials", "Manufacturer exporters", "DGFT", "Apply on DGFT portal"],
    ["EPCG (Export Promotion Capital Goods)", "Concessional duty", "Import capital goods at 0% duty", "Exporters with export obligation", "DGFT", "Online EPCG application"],
    ["Duty Drawback (All Industry Rate)", "Duty Rebate", "Pre-fixed % of FOB value", "All exporters", "CBIC / Customs", "Auto-claimed in Shipping Bill"],
    ["Interest Equalisation Scheme", "Credit Subsidy", "2-3% interest subvention on export credit", "MSME & select sectors", "DGFT / Banks", "Apply through lending bank"],
    ["Market Access Initiative (MAI)", "Promotion Support", "Reimbursement of export promotion expenses", "EPCs, Trade bodies", "DGFT", "Through Export Promotion Councils"],
    ["SEZ (Special Economic Zone) Benefits", "Tax Incentive", "Income tax exemption, duty-free imports", "SEZ unit holders", "SEZ Authority", "SEZ unit approval process"],
    ["Nirvik (Niryat Rin Vikas Yojana)", "Credit Insurance", "Higher insurance coverage, reduced premium", "Exporters with bank credit", "ECGC", "Through ECGC portal"],
  ],
};

// ─── Vendor Data ─────────────────────────────────────────────────────────────

const vendorData = [
  { sr: "1", category: "Construction Equipment", name: "Universal International Business Pvt. Ltd.", contact: "Narendra Nikumbh", rfqDate: "31-01-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Shree Ganesh Enterprises", contact: "Rupesh", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Ajax Engineering Ltd.", contact: "Rishikesh Nimal", rfqDate: "16-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Jaypee India Limited", contact: "Sachin Bhargav", rfqDate: "13-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Mahavir Enterprises", contact: "Nilesh Shah", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Mittal Construction", contact: "Rajendra Mittal", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Shri Project", contact: "Swapnil Patil", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Shree Arihant", contact: "Udya Shah", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "1", category: "Construction Equipment", name: "Tapasya Project", contact: "Naveen Tapasya", rfqDate: "04-03-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "Universal International Business Pvt. Ltd.", contact: "Narendra Nikumbh", rfqDate: "31-01-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "Shree Ganesh Enterprises", contact: "Rupesh", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "S S Enterprises", contact: "Shekhar Sarkar", rfqDate: "06-02-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "Mahavir Enterprises", contact: "Nilesh Shah", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "Mittal Construction", contact: "Rajendra Mittal", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "Shri Project", contact: "Swapnil Patil", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "2", category: "Construction Material", name: "Shree Arihant", contact: "Udya Shah", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "3", category: "Construction Hand and Tools", name: "The Hardware Depot", contact: "Guyana Vendor", rfqDate: "", remarks: "RFP shared" },
  { sr: "3", category: "Construction Hand and Tools", name: "National Hardware Ltd", contact: "Guyana Vendor", rfqDate: "", remarks: "RFP shared" },
  { sr: "3", category: "Construction Hand and Tools", name: "S. Jagmohan Hardware Supplies", contact: "Guyana Vendor", rfqDate: "", remarks: "RFP shared" },
  { sr: "3", category: "Construction Hand and Tools", name: "Ideal Supplies Inc.", contact: "Guyana Vendor", rfqDate: "", remarks: "RFP shared" },
  { sr: "3", category: "Construction Hand and Tools", name: "Toolsie Persaud Ltd.", contact: "Guyana Vendor", rfqDate: "", remarks: "RFP shared" },
  { sr: "3", category: "Construction Hand and Tools", name: "Shree Arihant", contact: "Udya Shah", rfqDate: "19-02-2026", remarks: "RFP shared" },
  { sr: "4", category: "Self-Loading Mobile Concrete", name: "Vertex Infra Core", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "4", category: "Self-Loading Mobile Concrete", name: "Schwing Stetter India", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "4", category: "Self-Loading Mobile Concrete", name: "Global-ERP Car Mix", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "4", category: "Self-Loading Mobile Concrete", name: "Daswell Construction Equipment", contact: "China Offices", rfqDate: "", remarks: "RFP shared" },
  { sr: "5", category: "Block Making Machine", name: "CYUN", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "5", category: "Block Making Machine", name: "QUNFENG", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "5", category: "Block Making Machine", name: "HONGFO", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "6", category: "Staff & Labour requirement", name: "Shree Ganesh Enterprises", contact: "Rupesh", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "6", category: "Staff & Labour requirement", name: "S S Enterprises", contact: "Shekhar Sarkar", rfqDate: "06-02-2026", remarks: "RFP shared" },
  { sr: "6", category: "Staff & Labour requirement", name: "Mahavir Enterprises", contact: "Nilesh Shah", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "7", category: "Safety Items", name: "Gravitech India", contact: "", rfqDate: "", remarks: "RFP shared" },
  { sr: "7", category: "Safety Items", name: "S S Enterprises", contact: "Shekhar Sarkar", rfqDate: "06-02-2026", remarks: "RFP shared" },
  { sr: "7", category: "Safety Items", name: "Mahavir Enterprises", contact: "Nilesh Shah", rfqDate: "10-02-2026", remarks: "RFP shared" },
  { sr: "8", category: "Office & Stationery", name: "S S Enterprises", contact: "Shekhar Sarkar", rfqDate: "06-02-2026", remarks: "RFP shared" },
  { sr: "8", category: "Office & Stationery", name: "Sundaram Enterprises", contact: "Sundaram", rfqDate: "16-02-2026", remarks: "RFP shared" },
  { sr: "9", category: "Electrical Items", name: "A M Powertech", contact: "Majid Shaikh", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "9", category: "Electrical Items", name: "Network Techlab", contact: "Pritesh Shukla", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "10", category: "Transformer (MEP Package)", name: "VisionVidyut", contact: "Pallavi / Reshma", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "10", category: "Transformer (MEP Package)", name: "Voltamp Transformer", contact: "Laxmikant Kulkarni", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "10", category: "Transformer (MEP Package)", name: "Telawne Power", contact: "Ashish Bagwe", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "12", category: "HT & LT Panels", name: "Symatic India", contact: "Tanush Tripathi", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "12", category: "HT & LT Panels", name: "Technocraft (ABB)", contact: "Vikrant Prabhakar Patil", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "12", category: "HT & LT Panels", name: "CG", contact: "Amit Sofat", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "12", category: "HT & LT Panels", name: "Arrow (Schneider)", contact: "Gangaram Dalvi", rfqDate: "02-03-2026", remarks: "RFP shared" },
  { sr: "13", category: "HT & LT Cables", name: "Apar Industries", contact: "Amit Chauhan", rfqDate: "04-03-2026", remarks: "RFP shared" },
  { sr: "13", category: "HT & LT Cables", name: "KEI Wires & Cables", contact: "Preeti Sawant", rfqDate: "04-03-2026", remarks: "RFP shared" },
  { sr: "13", category: "HT & LT Cables", name: "Kaushal Corporation (Polycab)", contact: "Vikram Thakker", rfqDate: "04-03-2026", remarks: "RFP shared" },
  { sr: "14", category: "Pumps", name: "Grundfoss", contact: "", rfqDate: "04-03-2026", remarks: "RFP shared" },
  { sr: "14", category: "Pumps", name: "Pooja Engineering", contact: "Sagar Shelke", rfqDate: "04-03-2026", remarks: "RFP shared" },
  { sr: "14", category: "Pumps", name: "Selva Unique Pump Solutions", contact: "Mr Karthikeyan K", rfqDate: "", remarks: "RFP shared" },
  { sr: "15", category: "PVC/CPVC/HDPE Pipes", name: "Satish - Upvc pipe line & valves", contact: "Ketan Sapre", rfqDate: "", remarks: "" },
  { sr: "16", category: "Electric Items", name: "Network Techlab", contact: "Pritesh Shukla", rfqDate: "", remarks: "RFQ email Shared" },
];

// ─── Employee Data ────────────────────────────────────────────────────────────

const employeeData = [
  { srNo: "1", empId: "21", empName: "[authorised representative]", designation: "CEO", doj: "23-08-1984", contactNo: "1425372137", dob: "23-08-1984", aadharNo: "7762366", pan: "BP267K", bankName: "asmp", accountNumber: "000000000000", ifscCode: "000005157", uanNo: "hiviygwvyjv" },
  { srNo: "2", empId: "22", empName: "Santosh Chougale", designation: "Delivery Head", doj: "14-Apr-25", contactNo: "1425372138", dob: "07-03-1982", aadharNo: "7762367", pan: "BP268K", bankName: "asmp", accountNumber: "000000000001", ifscCode: "000005158", uanNo: "hiviygwvyjv" },
  { srNo: "3", empId: "23", empName: "Manasi Mohite", designation: "Sr.Draftsman Architecture", doj: "05-May-25", contactNo: "1425372139", dob: "07-01-1979", aadharNo: "7762368", pan: "BP269K", bankName: "asmp", accountNumber: "000000000002", ifscCode: "000005159", uanNo: "hiviygwvyjv" },
  { srNo: "4", empId: "24", empName: "Jyoti Salve", designation: "QS & BD Support", doj: "05-May-25", contactNo: "1425372140", dob: "22-11-1989", aadharNo: "7762369", pan: "BP270K", bankName: "asmp", accountNumber: "000000000003", ifscCode: "000005160", uanNo: "hiviygwvyjv" },
  { srNo: "5", empId: "25", empName: "Ketki Nalawade", designation: "Architect", doj: "21-Jul-25", contactNo: "1425372141", dob: "11-11-2002", aadharNo: "7762370", pan: "BP271K", bankName: "asmp", accountNumber: "000000000004", ifscCode: "000005161", uanNo: "hiviygwvyjv" },
  { srNo: "6", empId: "26", empName: "S Kumar", designation: "HOD Electrical", doj: "01-Jun-25", contactNo: "1425372142", dob: "01-06-1956", aadharNo: "7762371", pan: "BP272K", bankName: "asmp", accountNumber: "000000000005", ifscCode: "000005162", uanNo: "hiviygwvyjv" },
  { srNo: "7", empId: "27", empName: "Mohd Eakib", designation: "Structural Design Engineer", doj: "07-Jul-25", contactNo: "1425372143", dob: "16-07-1998", aadharNo: "7762372", pan: "BP273K", bankName: "asmp", accountNumber: "000000000006", ifscCode: "000005163", uanNo: "hiviygwvyjv" },
  { srNo: "8", empId: "28", empName: "Mohini Rathod", designation: "Sr.Draftsman Architecture", doj: "01-Aug-25", contactNo: "1425372144", dob: "29-04-1990", aadharNo: "7762373", pan: "BP274K", bankName: "asmp", accountNumber: "000000000007", ifscCode: "000005164", uanNo: "hiviygwvyjv" },
  { srNo: "9", empId: "29", empName: "Prashant Bachim", designation: "Procurement", doj: "18-Aug-25", contactNo: "1425372145", dob: "22-12-1995", aadharNo: "7762374", pan: "BP275K", bankName: "asmp", accountNumber: "000000000008", ifscCode: "000005165", uanNo: "hiviygwvyjv" },
  { srNo: "10", empId: "30", empName: "Anand Choudhary", designation: "Office Boy", doj: "01-Aug-25", contactNo: "1425372146", dob: "09-08-2004", aadharNo: "7762375", pan: "BP276K", bankName: "asmp", accountNumber: "000000000009", ifscCode: "000005166", uanNo: "hiviygwvyjv" },
  { srNo: "11", empId: "31", empName: "UJJAL KUMAR SING", designation: "OPERATIONS HEAD", doj: "01-Apr-26", contactNo: "1425372147", dob: "00-01-1000", aadharNo: "7762376", pan: "BP277K", bankName: "asmp", accountNumber: "000000000010", ifscCode: "000005167", uanNo: "hiviygwvyjv" },
  { srNo: "12", empId: "32", empName: "Sarvanan R", designation: "Senior Electrical Engineer", doj: "10-Sep-25", contactNo: "1425372148", dob: "20-06-1978", aadharNo: "7762377", pan: "BP278K", bankName: "asmp", accountNumber: "000000000011", ifscCode: "000005168", uanNo: "hiviygwvyjv" },
  { srNo: "13", empId: "33", empName: "Jagdish Dubey", designation: "Driver", doj: "08-Sep-25", contactNo: "1425372149", dob: "06-07-1976", aadharNo: "7762378", pan: "BP279K", bankName: "asmp", accountNumber: "000000000012", ifscCode: "000005169", uanNo: "hiviygwvyjv" },
  { srNo: "14", empId: "34", empName: "Sanjeev Kumar", designation: "Head Operations-Southern Region", doj: "19-Sep-25", contactNo: "1425372150", dob: "09-12-1965", aadharNo: "7762379", pan: "BP280K", bankName: "asmp", accountNumber: "000000000013", ifscCode: "000005170", uanNo: "hiviygwvyjv" },
  { srNo: "15", empId: "35", empName: "Prasanth K", designation: "", doj: "13-Oct-25", contactNo: "1425372151", dob: "26-10-2000", aadharNo: "7762380", pan: "BP281K", bankName: "asmp", accountNumber: "000000000014", ifscCode: "000005171", uanNo: "hiviygwvyjv" },
  { srNo: "16", empId: "36", empName: "Vandana Shah", designation: "Head Business Development (AI)", doj: "03-Nov-25", contactNo: "1425372152", dob: "02-02-1989", aadharNo: "7762381", pan: "BP282K", bankName: "asmp", accountNumber: "000000000015", ifscCode: "000005172", uanNo: "hiviygwvyjv" },
  { srNo: "17", empId: "37", empName: "Suraj Morajkar", designation: "Junior Engineer", doj: "01-Dec-25", contactNo: "1425372153", dob: "02-10-2001", aadharNo: "7762382", pan: "BP283K", bankName: "asmp", accountNumber: "000000000016", ifscCode: "000005173", uanNo: "hiviygwvyjv" },
  { srNo: "18", empId: "38", empName: "Sorab Singh", designation: "Civil Engineer", doj: "25-Dec-25", contactNo: "1425372154", dob: "02-10-1990", aadharNo: "7762383", pan: "BP284K", bankName: "asmp", accountNumber: "000000000017", ifscCode: "000005174", uanNo: "hiviygwvyjv" },
  { srNo: "19", empId: "39", empName: "Aditya Chavan", designation: "AI Engineer", doj: "04-Apr-26", contactNo: "1425372155", dob: "27-02-1999", aadharNo: "7762384", pan: "BP285K", bankName: "asmp", accountNumber: "000000000018", ifscCode: "000005175", uanNo: "hiviygwvyjv" },
  { srNo: "20", empId: "40", empName: "Darshan Bhatia", designation: "Project Manager", doj: "20-Jan-26", contactNo: "1425372156", dob: "16-08-1969", aadharNo: "7762385", pan: "BP286K", bankName: "asmp", accountNumber: "000000000019", ifscCode: "000005176", uanNo: "hiviygwvyjv" },
  { srNo: "21", empId: "41", empName: "Jyoti Prakash", designation: "Sr.Civil Engineer", doj: "27-Jan-26", contactNo: "1425372157", dob: "04-02-1997", aadharNo: "7762386", pan: "BP287K", bankName: "asmp", accountNumber: "000000000020", ifscCode: "000005177", uanNo: "hiviygwvyjv" },
  { srNo: "22", empId: "42", empName: "Rishabh Thakur", designation: "MEP Coordinator", doj: "04-Feb-26", contactNo: "1425372158", dob: "19-08-1994", aadharNo: "7762387", pan: "BP288K", bankName: "asmp", accountNumber: "000000000021", ifscCode: "000005178", uanNo: "hiviygwvyjv" },
  { srNo: "23", empId: "43", empName: "Siddhesh Shedekar", designation: "Export Coordinator", doj: "14-Feb-26", contactNo: "1425372159", dob: "16-08-1990", aadharNo: "7762388", pan: "BP289K", bankName: "asmp", accountNumber: "000000000022", ifscCode: "000005179", uanNo: "hiviygwvyjv" },
  { srNo: "24", empId: "44", empName: "Jyoti Desai", designation: "BIM Modeler", doj: "16-Feb-26", contactNo: "1425372160", dob: "22-02-2001", aadharNo: "7762389", pan: "BP290K", bankName: "asmp", accountNumber: "000000000023", ifscCode: "000005180", uanNo: "hiviygwvyjv" },
  { srNo: "25", empId: "45", empName: "Prabhakar Shukla", designation: "Head Mechanical", doj: "18-Feb-26", contactNo: "1425372161", dob: "01-11-1988", aadharNo: "7762390", pan: "BP291K", bankName: "asmp", accountNumber: "000000000024", ifscCode: "000005181", uanNo: "hiviygwvyjv" },
  { srNo: "26", empId: "46", empName: "Mohd Sazid", designation: "Senior MEP – Site Engineer", doj: "01-Mar-26", contactNo: "1425372162", dob: "02-07-1995", aadharNo: "7762391", pan: "BP292K", bankName: "asmp", accountNumber: "000000000025", ifscCode: "000005182", uanNo: "hiviygwvyjv" },
  { srNo: "27", empId: "47", empName: "Raju Torane", designation: "Draftsman - Piping & FireFighting", doj: "01-Apr-26", contactNo: "1425372163", dob: "25-10-1977", aadharNo: "7762392", pan: "BP293K", bankName: "asmp", accountNumber: "000000000026", ifscCode: "000005183", uanNo: "hiviygwvyjv" },
  { srNo: "28", empId: "48", empName: "Sharjil Shaikh", designation: "Project Scheduler & Scrum", doj: "06-Apr-26", contactNo: "1425372164", dob: "21-Jan-97", aadharNo: "7762393", pan: "BP294K", bankName: "asmp", accountNumber: "000000000027", ifscCode: "000005184", uanNo: "hiviygwvyjv" },
  { srNo: "29", empId: "49", empName: "Anand Sharma", designation: "HR Executive", doj: "10-Apr-26", contactNo: "1425372165", dob: "05-10-2001", aadharNo: "7762394", pan: "BP295K", bankName: "asmp", accountNumber: "000000000028", ifscCode: "000005185", uanNo: "hiviygwvyjv" },
];
// ─── Component ────────────────────────────────────────────────────────────────


const formatCellData = (cellData: any) => {
  if (typeof cellData !== "string") return cellData;
  const str = cellData.trim();
  if ((str.startsWith("[") && str.endsWith("]")) || (str.startsWith("{") && str.endsWith("}"))) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) return "N/A";
        return parsed.map((item) => {
          if (typeof item === "object" && item !== null) {
            return Object.entries(item)
              .map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)}: ${v}`)
              .join(" | ");
          }
          return String(item);
        }).join("\n");
      } else if (typeof parsed === "object" && parsed !== null) {
        return Object.entries(parsed)
          .map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)}: ${v}`)
          .join(" | ");
      }
    } catch (e) {
      return cellData;
    }
  }
  return cellData;
};

export default function Chat() {
  const { theme } = useTheme();
  const isDark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [selectedDept, setSelectedDept] = useState("Department");
  const [structuralCollection, setStructuralCollection] = useState<string | null>(null);
  const [chatSessionId, setChatSessionId] = useState<number | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatHistory[]>([]);
  const [currentChatId, setCurrentChatId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsGenerating(false);
  };
  const [personalizationOpen, setPersonalizationOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [onboardingFormOpen, setOnboardingFormOpen] = useState(false);
  const [offerLetterFormOpen, setOfferLetterFormOpen] = useState(false);
  const [offerLetterData, setOfferLetterData] = useState<any | null>(null);
  const [relievingFormOpen, setRelievingFormOpen] = useState(false);
  const [relievingData, setRelievingData] = useState<any | null>(null);
  const [addPersonFormOpen, setAddPersonFormOpen] = useState(false);
  const [assetFormOpen, setAssetFormOpen] = useState(false);
  const [assetFormTab, setAssetFormTab] = useState<"Asset" | "IT Asset">("IT Asset");

  const initialItAssetData = { employeeId: "", employeeName: "", assets: [{ assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", description: "", software: { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } } }] };
  const initialGeneralAssetData = { vendorName: "", vendorPhone: "", vendorAddress: "", assets: [{ assetType: "", assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", maintenanceDate: "", description: "" }] };

  const [itAssetFormData, setItAssetFormData] = useState(initialItAssetData);
  const [generalAssetFormData, setGeneralAssetFormData] = useState(initialGeneralAssetData);
  const [genericUploadOpen, setGenericUploadOpen] = useState(false);
  const [genericUploadTitle, setGenericUploadTitle] = useState("");
  const [internalIssueFormOpen, setInternalIssueFormOpen] = useState(false);
  const [fileOptionsOpen, setFileOptionsOpen] = useState(false);
  // RAG state
  const [ragOnline, setRagOnline] = useState<boolean | null>(null); // null = checking
  const [uploadingFiles, setUploadingFiles] = useState<Record<string, "uploading" | "done" | "error">>({});
  const [, setIngestedSources] = useState<string[]>([]);
  const [lastCloudinaryUrl, setLastCloudinaryUrl] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: number; employee_id: string; department_id: string; email: string; name: string } | null>(null);
  const [personalization, setPersonalization] = useState({
    baseStyle: "Default",
    characteristics: {
      warm: "Default",
      enthusiastic: "Default",
      headersAndLists: "Default",
      emoji: "Default"
    },
    fastAnswers: true,
    customInstructions: "",
    aboutMe: {
      nickname: "",
      occupation: "",
      moreAboutMe: ""
    },
    memory: {
      saveMemories: true,
      referenceHistory: true
    }
  });

  useEffect(() => {
    const storedPersonalization = localStorage.getItem('personalization');
    if (storedPersonalization) {
      try {
        setPersonalization(JSON.parse(storedPersonalization));
      } catch (err) {
        console.error('Error parsing personalization from localStorage:', err);
      }
    }
  }, []);

  // Check if the Python RAG backend is online
  useEffect(() => {
    checkRAGHealth().then(setRagOnline);
  }, []);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');

    if (!storedUser) {
      navigate('/');
      return;
    }

    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        setCurrentUser(user);


        if (user.department_id) {
          setSelectedDept(departmentIdMap[user.department_id] || user.department_id);
        }

        // Fetch personalization from backend
        getPersonalization(user.id).then(data => {
          setPersonalization({
            baseStyle: data.base_style,
            characteristics: {
              warm: data.warm,
              enthusiastic: data.enthusiastic,
              headersAndLists: data.headers_and_lists,
              emoji: data.emoji
            },
            fastAnswers: data.fast_answers,
            customInstructions: data.custom_instructions,
            aboutMe: {
              nickname: data.nickname,
              occupation: data.occupation,
              moreAboutMe: data.more_about_me
            },
            memory: {
              saveMemories: data.save_memories,
              referenceHistory: data.reference_history
            }
          });
        }).catch(err => {
          console.error('Error fetching personalization:', err);
          // Fallback to localStorage if backend fails
          const storedPersonalization = localStorage.getItem('personalization');
          if (storedPersonalization) setPersonalization(JSON.parse(storedPersonalization));
        });
      } catch (err) {
        console.error('Error parsing user from localStorage:', err);
      }
    }
  }, []);

  // Load chat history from backend when user is set
  useEffect(() => {
    if (currentUser) {
      getUserChatSessions(currentUser.id)
        .then((sessions) => {
          // Convert backend ChatSession objects to ChatHistory objects
          const history: ChatHistory[] = sessions.map((session) => ({
            id: session.id,
            title: session.title || `Chat - ${new Date(session.created_at).toLocaleDateString()}`,
            messages: (session.messages || []).map((msg) => {
              const content = msg.content || {};
              return {
                id: msg.id,
                sender: msg.role === "user" ? "user" : "bot",
                timestamp: new Date(msg.created_at),
                text: typeof content.text === "string" ? content.text : "",
                tableData: content.tableData,
                diagramType: content.diagramType,
                resumeCards: content.resumeCards,
                showPortalLinks: content.showPortalLinks,
                showExportDashboardButton: content.showExportDashboardButton,
                employeeTable: content.employeeTable,

                showVendorManagementButton: content.showVendorManagementButton,              };
            }),
            timestamp: new Date(session.created_at),
          }));
          setChatHistory(history);
        })
        .catch((err) => {
          console.error("Error loading chat history:", err);
        });
    }
  }, [currentUser]);

  const updatePersonalizationState = (newSettings: Partial<typeof personalization>) => {
    const updated = { ...personalization, ...newSettings };
    setPersonalization(updated);
    localStorage.setItem('personalization', JSON.stringify(updated));

    if (currentUser) {
      // Map to backend snake_case
      const backendData: any = {};
      if (newSettings.baseStyle) backendData.base_style = newSettings.baseStyle;
      if (newSettings.characteristics) {
        if (newSettings.characteristics.warm) backendData.warm = newSettings.characteristics.warm;
        if (newSettings.characteristics.enthusiastic) backendData.enthusiastic = newSettings.characteristics.enthusiastic;
        if (newSettings.characteristics.headersAndLists) backendData.headers_and_lists = newSettings.characteristics.headersAndLists;
        if (newSettings.characteristics.emoji) backendData.emoji = newSettings.characteristics.emoji;
      }
      if (newSettings.fastAnswers !== undefined) backendData.fast_answers = newSettings.fastAnswers;
      if (newSettings.customInstructions !== undefined) backendData.custom_instructions = newSettings.customInstructions;
      if (newSettings.aboutMe) {
        if (newSettings.aboutMe.nickname !== undefined) backendData.nickname = newSettings.aboutMe.nickname;
        if (newSettings.aboutMe.occupation !== undefined) backendData.occupation = newSettings.aboutMe.occupation;
        if (newSettings.aboutMe.moreAboutMe !== undefined) backendData.more_about_me = newSettings.aboutMe.moreAboutMe;
      }
      if (newSettings.memory) {
        if (newSettings.memory.saveMemories !== undefined) backendData.save_memories = newSettings.memory.saveMemories;
        if (newSettings.memory.referenceHistory !== undefined) backendData.reference_history = newSettings.memory.referenceHistory;
      }

      updatePersonalization(currentUser.id, backendData).catch(err => {
        console.error('Error updating personalization in backend:', err);
      });
    }
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  };

  const normalizeDepartmentLabel = (value: string) => {
    if (!value) return "Department";
    if (departmentIdMap[value]) return departmentIdMap[value];
    const normalized = value.toLowerCase();
    if (normalized.includes("admin")) return "Admin";
    if (normalized.includes("export")) return "Export";
    if (normalized.includes("hr")) return "HR";
    if (normalized.includes("procurement")) return "Procurement";
    if (normalized.includes("pmg")) return "PMG";
    if (normalized.includes("structural")) return "Structural";
    return value;
  };

  const departmentLabel = normalizeDepartmentLabel(currentUser?.department_id ?? selectedDept);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const docsInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pptInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const restoreChatId = (location.state as { restoreChatId?: number } | null)?.restoreChatId;
    if (!restoreChatId) return;

    const found = chatHistory.find((c) => c.id === restoreChatId);
    if (found) {
      setMessages(found.messages);
      setCurrentChatId(found.id);
      setChatSessionId(found.id);
    }
  }, [location.state, chatHistory]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
    }
  }, [inputValue]);

  // ─── Bot Response Logic ───────────────────────────────────────────────────

  const getBotResponse = (_userText: string): {
    text: string;
    tableData?: TableData;
    diagramType?: Message["diagramType"];
    resumeCards?: ResumeCard[];
    showPortalLinks?: boolean;
    showExportDashboardButton?: boolean;
    employeeTable?: boolean;
    showVendorManagementButton?: boolean;
  } => {
    const trimmed = _userText.trim();
    const lowerTrimmed = trimmed.toLowerCase();

    // ── HR – Resume Natural Language Queries ──────────────────────────────
    if (selectedDept === "HR") {
      if (
        lowerTrimmed.includes("resume") ||
        lowerTrimmed.includes("candidate") ||
        lowerTrimmed.includes("cv") ||
        lowerTrimmed.includes("applicant") ||
        lowerTrimmed.includes("who is") ||
        lowerTrimmed.includes("how many") ||
        lowerTrimmed.includes("which candidate") ||
        lowerTrimmed.includes("shortlisted") ||
        lowerTrimmed.includes("experience")
      ) {
        let filtered = [...resumeData];
        let introText = "";

        // "how many resumes for X department"
        const howManyDept = departments.find(
          (d) => lowerTrimmed.includes("how many") && lowerTrimmed.includes(d.toLowerCase())
        );
        if (howManyDept) {
          filtered = resumeData.filter((r) => r.dept.toLowerCase() === howManyDept.toLowerCase());
          introText = `We have ${filtered.length} resume${filtered.length !== 1 ? "s" : ""} for the ${howManyDept} department:`;
          return { text: introText, resumeCards: filtered };
        }

        // "how many resumes total"
        if (
          lowerTrimmed.includes("how many") &&
          (lowerTrimmed.includes("total") || lowerTrimmed.includes("resume") || lowerTrimmed.includes("candidate"))
        ) {
          introText = `We currently have ${resumeData.length} resumes uploaded across all departments:`;
          return { text: introText, resumeCards: resumeData };
        }

        // experience year queries
        const yearMatch = lowerTrimmed.match(/(\d+)\s*year/);
        if (yearMatch) {
          const queryYear = parseInt(yearMatch[1]);
          const isMoreThan =
            lowerTrimmed.includes("more than") ||
            lowerTrimmed.includes("above") ||
            lowerTrimmed.includes("over") ||
            lowerTrimmed.includes("greater");
          const isLessThan =
            lowerTrimmed.includes("less than") ||
            lowerTrimmed.includes("under") ||
            lowerTrimmed.includes("below");

          const expToNumber = (exp: string): number => {
            if (exp.includes("<")) return 0;
            const m = exp.match(/\d+/);
            return m ? parseInt(m[0]) : 0;
          };

          if (isMoreThan) {
            filtered = resumeData.filter((r) => expToNumber(r.exp) > queryYear);
            introText = `Candidates with more than ${queryYear} years of experience:`;
          } else if (isLessThan) {
            filtered = resumeData.filter((r) => expToNumber(r.exp) < queryYear);
            introText = `Candidates with less than ${queryYear} years of experience:`;
          } else {
            filtered = resumeData.filter((r) => expToNumber(r.exp) === queryYear);
            if (filtered.length === 0) {
              filtered = resumeData.filter((r) => Math.abs(expToNumber(r.exp) - queryYear) <= 1);
              introText = `No exact match for ${queryYear} years. Here are candidates closest to that experience:`;
            } else {
              introText = `Candidates with ${queryYear} years of experience:`;
            }
          }

          const deptMatch = departments.find((d) => lowerTrimmed.includes(d.toLowerCase()));
          if (deptMatch) {
            filtered = filtered.filter((r) => r.dept.toLowerCase() === deptMatch.toLowerCase());
            introText += ` (${deptMatch} only)`;
          }

          if (filtered.length === 0) {
            return { text: "No candidates found matching that experience range.", resumeCards: [] };
          }
          return { text: introText, resumeCards: filtered };
        }

        // "who is shortlisted"
        if (lowerTrimmed.includes("shortlisted") || lowerTrimmed.includes("who is shortlist")) {
          filtered = resumeData.filter((r) => r.status === "Shortlisted");
          const deptMatch = departments.find((d) => lowerTrimmed.includes(d.toLowerCase()));
          if (deptMatch) {
            filtered = filtered.filter((r) => r.dept.toLowerCase() === deptMatch.toLowerCase());
            introText = `Shortlisted candidates for ${deptMatch}:`;
          } else {
            introText = "Here are all shortlisted candidates so far:";
          }
          return { text: introText, resumeCards: filtered };
        }

        // "who is rejected"
        if (lowerTrimmed.includes("rejected") || lowerTrimmed.includes("who is reject")) {
          filtered = resumeData.filter((r) => r.status === "Rejected");
          return { text: "Here are the rejected candidates:", resumeCards: filtered };
        }

        // "under review"
        if (lowerTrimmed.includes("under review") || lowerTrimmed.includes("still review")) {
          filtered = resumeData.filter((r) => r.status === "Under Review");
          return { text: "Candidates currently under review:", resumeCards: filtered };
        }

        // level filters
        if (lowerTrimmed.includes("senior")) {
          filtered = resumeData.filter((r) => r.level === "Senior");
          return { text: "Here are all senior-level candidates:", resumeCards: filtered };
        }
        if (lowerTrimmed.includes("junior")) {
          filtered = resumeData.filter((r) => r.level === "Junior");
          return { text: "Here are all junior-level candidates:", resumeCards: filtered };
        }
        if (lowerTrimmed.includes("mid level") || lowerTrimmed.includes("mid-level")) {
          filtered = resumeData.filter((r) => r.level === "Mid-Level");
          return { text: "Here are all mid-level candidates:", resumeCards: filtered };
        }
        if (lowerTrimmed.includes("fresher")) {
          filtered = resumeData.filter((r) => r.level === "Fresher");
          return { text: "Here are fresher candidates:", resumeCards: filtered };
        }

        // department only
        const deptOnly = departments.find((d) => lowerTrimmed.includes(d.toLowerCase()));
        if (deptOnly) {
          filtered = resumeData.filter((r) => r.dept.toLowerCase() === deptOnly.toLowerCase());
          return { text: `Here are all resumes for ${deptOnly}:`, resumeCards: filtered };
        }

        // generic fallback: show all
        return { text: `Here are all ${resumeData.length} uploaded resumes:`, resumeCards: resumeData };
      }

    }

    // ── Architecture & Structural – NBC / MIDC Building Code ──────────────
    if (selectedDept === "Architecture" || selectedDept === "Structural") {
      if (lowerTrimmed.includes("nbc door") || lowerTrimmed.includes("door size") || lowerTrimmed.includes("door requirement") || lowerTrimmed.includes("door width") || lowerTrimmed.includes("door specification"))
        return { text: "Here are the minimum door size requirements as per NBC 2016 (National Building Code of India):", tableData: nbcDoorData };
      if (lowerTrimmed.includes("nbc window") || lowerTrimmed.includes("window specification") || lowerTrimmed.includes("window size") || lowerTrimmed.includes("ventilation specification") || lowerTrimmed.includes("light and ventilation") || lowerTrimmed.includes("window and ventilation"))
        return { text: "Below are the minimum window and ventilation requirements as per NBC 2016, Part-3:", tableData: nbcWindowData };
      if (lowerTrimmed.includes("room size") || lowerTrimmed.includes("minimum room") || lowerTrimmed.includes("nbc room") || lowerTrimmed.includes("room dimension") || lowerTrimmed.includes("room requirement"))
        return { text: "Here are the minimum room size requirements as per NBC 2016, Part-3, Clause 4.1:", tableData: nbcRoomSizeData };
      if (lowerTrimmed.includes("staircase") || lowerTrimmed.includes("stair") || lowerTrimmed.includes("nbc stair") || lowerTrimmed.includes("riser") || lowerTrimmed.includes("tread") || lowerTrimmed.includes("handrail"))
        return { text: "Here are the staircase design specifications as per NBC 2016, Part-3, Clause 4.9:", tableData: nbcStaircaseData };
      if (lowerTrimmed.includes("midc door") || lowerTrimmed.includes("industrial door") || lowerTrimmed.includes("factory door") || lowerTrimmed.includes("loading bay"))
        return { text: "Below are door size standards for MIDC industrial plots as per MIDC Design Manual and Factory Act 1948:", tableData: midcIndustrialDoorData };
      if (lowerTrimmed.includes("midc window") || lowerTrimmed.includes("industrial window") || lowerTrimmed.includes("midc ventilation") || lowerTrimmed.includes("factory ventilation") || lowerTrimmed.includes("industrial ventilation"))
        return { text: "Here are the window and ventilation requirements for MIDC industrial buildings:", tableData: midcWindowVentData };
      if (lowerTrimmed.includes("midc setback") || lowerTrimmed.includes("setback") || lowerTrimmed.includes("plot coverage") || lowerTrimmed.includes("fsi") || lowerTrimmed.includes("far") || lowerTrimmed.includes("midc rule") || lowerTrimmed.includes("midc plot"))
        return { text: "Here are the MIDC setback, plot coverage, and development control regulations for industrial plots:", tableData: midcSetbackData };
      if (lowerTrimmed.includes("load requirement") || lowerTrimmed.includes("structural load") || lowerTrimmed.includes("dead load") || lowerTrimmed.includes("live load") || lowerTrimmed.includes("is 875") || lowerTrimmed.includes("seismic") || lowerTrimmed.includes("wind load") || lowerTrimmed.includes("load table") || lowerTrimmed.includes("load calculation"))
        return { text: "Here is the structural load reference table as per IS 875 and IS 1893:2016 for Mumbai / Navi Mumbai region:", tableData: structuralLoadData };
      if ((lowerTrimmed.includes("door") && (lowerTrimmed.includes("diagram") || lowerTrimmed.includes("elevation"))) || lowerTrimmed.includes("door elevation diagram"))
        return { text: "Here's the NBC 2016 standard door elevation diagram:", diagramType: "nbc-door-elevation" };
      if ((lowerTrimmed.includes("staircase") && (lowerTrimmed.includes("diagram") || lowerTrimmed.includes("section"))) || lowerTrimmed.includes("staircase section diagram") || lowerTrimmed.includes("stair diagram"))
        return { text: "Here's the NBC 2016 staircase section diagram:", diagramType: "nbc-staircase-section" };
      if ((lowerTrimmed.includes("setback") && (lowerTrimmed.includes("diagram") || lowerTrimmed.includes("plan"))) || lowerTrimmed.includes("setback plan diagram") || lowerTrimmed.includes("show setback diagram"))
        return { text: "Here's the MIDC industrial plot setback diagram:", diagramType: "midc-setback-plan" };
      if ((lowerTrimmed.includes("room") && (lowerTrimmed.includes("diagram") || lowerTrimmed.includes("layout"))) || lowerTrimmed.includes("room layout diagram"))
        return { text: "Here's the NBC 2016 typical residential layout diagram:", diagramType: "nbc-room-layout" };
      if ((lowerTrimmed.includes("window") && (lowerTrimmed.includes("diagram") || lowerTrimmed.includes("elevation"))) || lowerTrimmed.includes("window elevation diagram"))
        return { text: "Here's the NBC 2016 window and ventilation diagram:", diagramType: "nbc-window-elevation" };
      if ((lowerTrimmed.includes("industrial") && (lowerTrimmed.includes("diagram") || lowerTrimmed.includes("layout"))) || lowerTrimmed.includes("industrial layout diagram") || lowerTrimmed.includes("midc layout"))
        return { text: "Here's the MIDC industrial building layout diagram:", diagramType: "midc-industrial-layout" };
    }

    // ── Procurement & PMG ─────────────────────────────────────────────────
    if (selectedDept === "Procurement" || selectedDept === "PMG") {
      if (lowerTrimmed.includes("open vendor registration") || lowerTrimmed.includes("register vendor") || lowerTrimmed.includes("vendor registration form") || lowerTrimmed.includes("new vendor form"))
        return { text: selectedDept === "PMG" ? "PMG department does not have access to vendor registration." : "Use the Procurement Dashboard to generate and email vendor registration links.", showVendorManagementButton: selectedDept === "Procurement" };

      // Vendor management/approval queries
      if (lowerTrimmed.includes("vendor management") || lowerTrimmed.includes("vendor approval") || lowerTrimmed.includes("approve vendor") || lowerTrimmed.includes("vendor registration") || lowerTrimmed.includes("pending vendor") || lowerTrimmed.includes("show vendor management") || lowerTrimmed.includes("manage vendor") || lowerTrimmed.includes("vendor database") || lowerTrimmed.includes("vendor master"))
        return { text: selectedDept === "PMG" ? "To access the master vendor database, please visit the PMG Dashboard." : "To manage vendor registrations, approvals, and blacklisting, please visit the Procurement Dashboard.", showVendorManagementButton: true };

      if (lowerTrimmed.includes("vendor list as per category") || lowerTrimmed.includes("fetch vendor list"))
        return { text: "Here is the comprehensive vendor list categorized by project package:", tableData: { headers: ["Sr. No.", "Category", "Company Name", "Contact Person", "RFQ Date", "Remarks"], rows: vendorData.map((v) => [v.sr, v.category, v.name, v.contact, v.rfqDate, v.remarks]) }, showVendorManagementButton: true };
      if (lowerTrimmed.includes("rfq mailed in month")) {
        const filtered = vendorData.filter((v) => v.rfqDate.includes("-02-2026") || v.rfqDate.includes("-03-2026"));
        return { text: "Here are the vendors with RFQ/RFP emails shared in Feb & Mar 2026:", tableData: { headers: ["Sr. No.", "Category", "Company Name", "Contact Person", "RFQ Date", "Remarks"], rows: filtered.map((v) => [v.sr, v.category, v.name, v.contact, v.rfqDate, v.remarks]) } };
      }
      if (lowerTrimmed.includes("rfq mailed in week")) {
        const filtered = vendorData.filter((v) => v.rfqDate.includes("02-03-2026") || v.rfqDate.includes("04-03-2026"));
        return { text: "Here are the vendors with RFQ/RFP emails shared this week (Early March 2026):", tableData: { headers: ["Sr. No.", "Category", "Company Name", "Contact Person", "RFQ Date", "Remarks"], rows: filtered.map((v) => [v.sr, v.category, v.name, v.contact, v.rfqDate, v.remarks]) } };
      }
    }

    // ── Export Department ─────────────────────────────────────────────────
    if (selectedDept === "Export") {
      // FTA queries
      if (lowerTrimmed.includes("fta") || lowerTrimmed.includes("free trade") || lowerTrimmed.includes("trade agreement") || lowerTrimmed.includes("cepa") || lowerTrimmed.includes("ceca"))
        return { text: "Here is the list of Free Trade Agreements (FTAs), CEPAs and CECAs India has signed or is currently negotiating:", tableData: ftaListData };

      // Shipment queries
      if (lowerTrimmed.includes("active shipment") || lowerTrimmed.includes("shipment status") || lowerTrimmed.includes("delivery status") || lowerTrimmed.includes("in transit"))
        return { text: "Here are the currently active export shipments with their status, documentation, and estimated arrival dates:", tableData: activeShipmentData };

      // HS Code queries
      if (lowerTrimmed.includes("hs code") || lowerTrimmed.includes("harmonized") || lowerTrimmed.includes("customs code") || lowerTrimmed.includes("duty code"))
        return { text: "Here is the HS Code reference table for construction and MEP materials commonly exported by COMPANY:", tableData: hsCodeData };

      // Compliance checklist
      if (lowerTrimmed.includes("compliance") || lowerTrimmed.includes("checklist") || lowerTrimmed.includes("export doc") || lowerTrimmed.includes("lut") || lowerTrimmed.includes("iec") || lowerTrimmed.includes("shipping bill"))
        return { text: "Here is the export compliance checklist covering all mandatory and recommended documents for exporting from India:", tableData: exportComplianceData };

      // Portal queries
      if (lowerTrimmed.includes("portal") || lowerTrimmed.includes("dgft") || lowerTrimmed.includes("icegate") || lowerTrimmed.includes("cbic") || lowerTrimmed.includes("fieo") || lowerTrimmed.includes("capexil") || lowerTrimmed.includes("eepc") || lowerTrimmed.includes("apeda") || lowerTrimmed.includes("mpeda") || lowerTrimmed.includes("official website"))
        return { text: "Here are the most important official portals for export operations, compliance, and trade facilitation in India:", tableData: exportPortalsData, showPortalLinks: true };

      // RoDTEP queries
      if (lowerTrimmed.includes("rodtep") || lowerTrimmed.includes("duty remission") || lowerTrimmed.includes("export incentive rate") || lowerTrimmed.includes("rebate rate"))
        return { text: "Here are the RoDTEP (Remission of Duties and Taxes on Exported Products) rates applicable to commonly exported construction and MEP products:", tableData: rodtepRatesData };

      // Country-wise export stats
      if (lowerTrimmed.includes("country") || lowerTrimmed.includes("export stats") || lowerTrimmed.includes("destination") || lowerTrimmed.includes("market") || lowerTrimmed.includes("top countries"))
        return { text: "Here are country-wise export statistics for FY 2025-26 showing top export destinations, commodities, and trade terms:", tableData: countryExportStatsData };

      // Export incentives/schemes
      if (lowerTrimmed.includes("incentive") || lowerTrimmed.includes("scheme") || lowerTrimmed.includes("epcg") || lowerTrimmed.includes("advance authorisation") || lowerTrimmed.includes("duty drawback") || lowerTrimmed.includes("benefit"))
        return { text: "Here are the major export incentive schemes available to Indian exporters in 2026:", tableData: exportIncentivesData };
    }

    // ── Admin Department ──────────────────────────────────────────────────
    if (selectedDept === "Admin") {
      if (lowerTrimmed.includes("dashboard") || lowerTrimmed.includes("admin dashboard") || lowerTrimmed.includes("onboarding list")) {
        return { text: "To review candidate onboarding submissions, edit details, assign employee IDs, and manage the Employee Master Data directory, please visit the Admin Dashboard.", showVendorManagementButton: true };
      }
      if (lowerTrimmed.includes("all employee") || lowerTrimmed.includes("employee master data") || lowerTrimmed.includes("show all"))
        return { text: "Here is the complete employee master data:", tableData: { headers: ["Sr.No", "Emp ID", "Employee Name", "Designation", "DOJ", "Contact No", "DOB", "Aadhar No.", "PAN", "Bank Name", "Account Number", "IFSC Code", "UAN No."], rows: employeeData.map((e) => [e.srNo, e.empId, e.empName, e.designation, e.doj, e.contactNo, e.dob, e.aadharNo, e.pan, e.bankName, e.accountNumber, e.ifscCode, e.uanNo]) }, employeeTable: true };
      if (lowerTrimmed.includes("joining date") || lowerTrimmed.includes("recent joining") || lowerTrimmed.includes("by joining")) {
        const sorted = [...employeeData].sort((a, b) => {
          const da = new Date(a.doj.includes("-") ? a.doj.split("-").reverse().join("-") : a.doj);
          const db = new Date(b.doj.includes("-") ? b.doj.split("-").reverse().join("-") : b.doj);
          return db.getTime() - da.getTime();
        });
        return { text: "Here are all employees sorted by joining date (most recent first):", tableData: { headers: ["Sr.No", "Emp ID", "Employee Name", "Designation", "DOJ", "Contact No"], rows: sorted.map((e) => [e.srNo, e.empId, e.empName, e.designation, e.doj, e.contactNo]) }, employeeTable: true };
      }
      if (lowerTrimmed.includes("department") || lowerTrimmed.includes("designation"))
        return { text: "Here is the employee data with designation information:", tableData: { headers: ["Emp ID", "Employee Name", "Designation", "DOJ", "Contact No", "Email (inferred)"], rows: employeeData.map((e) => [e.empId, e.empName, e.designation, e.doj, e.contactNo, `${e.empName.toLowerCase().replace(/\s+/g, ".")}@company.ai`]) }, employeeTable: true };
      if (lowerTrimmed.includes("complete") || lowerTrimmed.includes("details") || lowerTrimmed.includes("employee detail"))
        return { text: "Here are the complete employee details including bank and identification information:", tableData: { headers: ["Emp ID", "Name", "Designation", "DOJ", "Contact", "PAN", "Aadhar", "Bank", "Account No", "IFSC"], rows: employeeData.map((e) => [e.empId, e.empName, e.designation, e.doj, e.contactNo, e.pan, e.aadharNo, e.bankName, e.accountNumber, e.ifscCode]) }, employeeTable: true };
    }

    // ── Finance Department ────────────────────────────────────────────────
    if (selectedDept === "Finance") {
      if (lowerTrimmed.includes("dashboard") || lowerTrimmed.includes("overview") || lowerTrimmed.includes("finance dashboard") || lowerTrimmed.includes("budget") || lowerTrimmed.includes("analytics")) {
        return { text: "To view complete financial analytics, revenue metrics, expense breakdowns, accounts receivable/payable, and budget vs actual reports, please visit the Finance Dashboard.", showVendorManagementButton: true };
      }
    }

    if (predefinedResponses[trimmed]) {
      const r = predefinedResponses[trimmed];
      return { text: r.intro, tableData: r.tableData };
    }
    
    if (["Structural", "Architecture", "Mechanical", "Electrical", "Plumbing"].includes(selectedDept)) {
      return { text: "⚠️ Unable to connect to RAG backend server. Please make sure the server on port 5001 is running." };
    }

    const fallback = genericFallback[selectedDept];
    if (fallback) return { text: fallback.intro, tableData: fallback.tableData };

    return { text: `Thank you for your message. I'm the ${selectedDept} AI assistant. This is a demo response — your actual AI-powered answers will appear here.` };
  };

  const extractMarkdownTable = (text: string): { text: string; tableData?: TableData; employeeTable?: boolean } => {
    const tableRegex = /(\|[^\n]+\|\r?\n\|[-:| ]+\|\r?\n(?:\|[^\n]+\|\r?\n?)*)/;
    const match = text.match(tableRegex);
    if (!match) return { text };

    const tableStr = match[0];
    const lines = tableStr.trim().split(/\r?\n/);
    if (lines.length < 2) return { text };

    const headers = lines[0].split('|').map(s => s.trim()).filter(s => s !== "");
    const rows: string[][] = [];
    
    for (let i = 2; i < lines.length; i++) {
      const row = lines[i].split('|').map(s => s.trim()).slice(1, -1);
      if (row.length > 0) {
        rows.push(row);
      }
    }

    const remainingText = text.replace(tableRegex, '').trim();
    return { text: remainingText, tableData: { headers, rows, rawRows: rows }, employeeTable: true };
  };

  const formatEmployeeQueryCell = (value: unknown): string => {
    if (value === null || value === undefined) {
      return "";
    }

    if (value instanceof Date) {
      return value.toLocaleString();
    }

    if (typeof value === "object") {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }

    return String(value);
  };

  const formatEmployeeQueryHeader = (header: string): string => {

    return header
      .replace(/_/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, (match) => match.toUpperCase());
  };

  const convertEmployeeQueryResult = (result: EmployeeQueryResult): {
    text: string;
    tableData?: TableData;
    employeeTable?: boolean;
  } => {
    const headers =
      result.columns.length > 0
        ? result.columns
        : result.rows.length > 0
          ? Object.keys(result.rows[0] ?? {})
          : [];
    const tableHeaders = headers.map(formatEmployeeQueryHeader);
    const rows = result.rows.map((row) =>
      headers.map((header) => formatEmployeeQueryCell((row as Record<string, unknown>)[header]))
    );
    const rawRows = result.rows.map((row) => headers.map((header) => (row as Record<string, unknown>)[header]));

    return {
      text: result.answer,
      tableData: tableHeaders.length > 0 ? { headers: tableHeaders, rows, rawRows } : undefined,
      employeeTable: tableHeaders.length > 0,
    };
  };

  const resolveBotResponse = async (userText: string, signal?: AbortSignal, onChunk?: (chunk: string) => void): Promise<{
    text: string;
    tableData?: TableData;
    diagramType?: Message["diagramType"];
    resumeCards?: ResumeCard[];
    showPortalLinks?: boolean;
    showExportDashboardButton?: boolean;
    employeeTable?: boolean;

    showVendorManagementButton?: boolean;  }> => {
    if (departmentLabel === "Admin" || departmentLabel === "HR") {
      try {
        const employeeResult = await queryEmployeeData(userText);
        return convertEmployeeQueryResult(employeeResult);
      } catch (error: any) {
        console.error("Employee query pipeline fallback:", error);
        const errorMsg = error instanceof Error ? error.message : String(error);
        if (
          !errorMsg.includes("does not look like an employee data query") &&
          !errorMsg.includes("fetch") && // Don't show network errors as chat messages
          !errorMsg.includes("Failed to fetch")
        ) {
          return { text: `⚠️ Pipeline Error: ${errorMsg}` };
        }
      }
    }

    try {
      const queryDept = currentUser?.department_id ?? selectedDept;
      const isEngineeringDept = ["Architecture", "Structural", "Mechanical", "Electrical", "Plumbing"].includes(departmentLabel);
      const collectionName = (isEngineeringDept && structuralCollection) ? structuralCollection : undefined;
      const ragResponse = await queryRAG(userText, queryDept, 10, [], lastCloudinaryUrl ?? undefined, signal, onChunk, collectionName);
      if (ragResponse && ragResponse.answer) {
        return extractMarkdownTable(ragResponse.answer);
      }
    } catch (error: any) {
      if (error.name === "AbortError" || (error.message && error.message.includes("aborted"))) {
        return { text: "Generation stopped by user." };
      }
      console.error("RAG Query Error:", error);
    }

    return getBotResponse(userText);
  };

  // ─── Message Handlers ─────────────────────────────────────────────────────

  const handleSendMessage = async (e: React.FormEvent, overrideText?: string) => {
    e.preventDefault();
    if (isGenerating) return;

    const textToSend = overrideText ?? inputValue;
    if (!textToSend.trim() && attachedFiles.length === 0) return;

    setIsGenerating(true);
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    let messageText = textToSend;
    if (attachedFiles.length > 0) {
      const fileNames = attachedFiles.map((f) => f.name).join(", ");
      messageText += `\n\n[Attached files: ${fileNames}]`;
    }

    const userMessage: Message = { id: Date.now(), text: messageText, sender: "user", timestamp: new Date() };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setAttachedFiles([]);
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    // Save user message to backend and get/create session
    let sessionId = chatSessionId;
    if (currentUser) {
      try {
        // Create chat session if it doesn't exist
        if (!sessionId) {
          const session = await createChatSession(
            currentUser.id,
            currentUser.department_id,
            textToSend.substring(0, 50) + (textToSend.length > 50 ? "..." : "")
          );
          sessionId = session.id;
          setChatSessionId(sessionId);
        }

        // Save user message
        await addMessage(sessionId, "user", { text: messageText });
      } catch (error) {
        console.error("Error saving user message:", error);
      }
    }

    // Use the sessionId we have (either from state or just created)
    const finalSessionId = sessionId;

    setTimeout(async () => {
      // If the user only attached files without typing a query, show upload confirmation
      // instead of sending an empty query to the pipeline
      let response: {
        text: string;
        tableData?: TableData;
        diagramType?: Message["diagramType"];
        resumeCards?: ResumeCard[];
        showPortalLinks?: boolean;
        showExportDashboardButton?: boolean;
        employeeTable?: boolean;
        showVendorManagementButton?: boolean;
      };

      if (!textToSend.trim()) {
        response = {
          text: "✅ File uploaded and ingested successfully! You can now ask questions about the data, or say something like **\"save this data in the database\"** to import it.",
        };
      } else {
        response = await resolveBotResponse(textToSend, signal);
      }

      const botMessage: Message = {
        id: Date.now() + 1,
        text: response.text,
        sender: "bot",
        timestamp: new Date(),
        tableData: response.tableData,
        diagramType: response.diagramType,
        resumeCards: response.resumeCards,
        showPortalLinks: response.showPortalLinks,
        employeeTable: response.employeeTable,

        showVendorManagementButton: response.showVendorManagementButton,      };

      // Save bot message to backend
      if (currentUser && finalSessionId) {
        try {
          await addMessage(finalSessionId, "assistant", response);
        } catch (error) {
          console.error("Error saving bot message:", error);
        }
      }

      setMessages((prev) => {
        const newMessages = [...prev, botMessage];
        if (currentChatId === null && prev.length === 1) {
          const newChat: ChatHistory = {
            id: finalSessionId || Date.now(), // Use the real database ID if available
            title: prev[0]?.text.substring(0, 40) + (prev[0]?.text.length > 40 ? "..." : ""),
            messages: newMessages,
            timestamp: new Date(),
          };
          setChatHistory((h) => [newChat, ...h]);
          setCurrentChatId(newChat.id);
        } else if (currentChatId !== null) {
          setChatHistory((h) => h.map((c) => (c.id === currentChatId ? { ...c, messages: newMessages } : c)));
        }
        return newMessages;
      });
      setIsGenerating(false);
    }, 800);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate("/");
  };


  /**
   * handleFileSelect — called when the user picks files from the Plus menu.
   * Immediately uploads each file to the Python VaultRAG backend, updating
   * per-file status badges in the UI.
   */
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files) as File[];
    setAttachedFiles((prev) => [...prev, ...files]);

    // Upload each file to the RAG backend immediately
    for (const file of files) {
      setUploadingFiles((prev) => ({ ...prev, [file.name]: "uploading" }));
      try {
        const deptId = currentUser?.department_id ?? undefined;
        const uploadResult = await uploadDocumentToRAG(file, deptId);
        setUploadingFiles((prev) => ({ ...prev, [file.name]: "done" }));
        if (uploadResult.cloudinary_url) {
          setLastCloudinaryUrl(uploadResult.cloudinary_url);
        }
        setIngestedSources((prev) =>
          prev.includes(file.name) ? prev : [...prev, file.name]
        );
      } catch (err) {
        console.error("[RAG] Upload failed for", file.name, err);
        setUploadingFiles((prev) => ({ ...prev, [file.name]: "error" }));
      }
    }

    // Reset the input so the same file can be re-selected if needed
    e.target.value = "";
  };

  const removeFile = (index: number) => {
    const file = attachedFiles[index];
    if (file) {
      setUploadingFiles((prev) => {
        const next = { ...prev };
        delete next[file.name];
        return next;
      });
    }
    setAttachedFiles(attachedFiles.filter((_, i) => i !== index));
  };

  const todayChats = chatHistory.filter((c) => c.timestamp.toDateString() === new Date().toDateString());
  const olderChats = chatHistory.filter((c) => c.timestamp.toDateString() !== new Date().toDateString());

  const handleNewChat = () => {
    if (messages.length > 0 && currentChatId === null) {
      const newChat: ChatHistory = { id: Date.now(), title: messages[0]?.text.substring(0, 30) + "..." || "New Chat", messages, timestamp: new Date() };
      setChatHistory([newChat, ...chatHistory]);
    }
    setMessages([]);
    setCurrentChatId(null);
    setChatSessionId(null);
  };

  const handleSelectChat = (chatId: number) => {
    const found = chatHistory.find((c) => c.id === chatId);
    if (found) {
      setMessages(found.messages);
      setCurrentChatId(chatId);
      setChatSessionId(chatId);
    }
  };

  // ─── Resume Card Renderer ─────────────────────────────────────────────────

  const renderResumeCards = (cards: ResumeCard[]) => {
    if (cards.length === 0)
      return <p className="text-sm text-gray-400 italic mt-1">No candidates found matching your filter.</p>;

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
        {cards.map((r, i) => {
          const statusColor =
            r.status === "Shortlisted" ? "text-green-700 bg-green-50 border-green-200" :
              r.status === "Rejected" ? "text-red-700 bg-red-50 border-red-200" :
                "text-yellow-700 bg-yellow-50 border-yellow-200";
          const barWidth =
            r.level === "Fresher" ? "10%" :
              r.level === "Junior" ? "25%" :
                r.level === "Mid-Level" ? "50%" : "80%";
          return (
            <div key={i} className="border border-gray-200 rounded-xl p-4 hover:border-[#010073]/30 hover:shadow-sm transition-all bg-white flex flex-col gap-3">
              {/* Top Row */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0" style={{ backgroundColor: "#010073" }}>
                    {r.initials}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{r.name}</p>
                    <p className="text-xs text-muted-foreground">{r.dept}</p>
                  </div>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${statusColor}`}>{r.status}</span>
              </div>
              {/* Experience Bar */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-20 flex-shrink-0">Experience</span>
                <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: barWidth }} />
                </div>
                <span className="text-xs font-medium text-foreground w-24 text-right flex-shrink-0">{r.exp} · {r.level}</span>
              </div>
              {/* Skills */}
              <div className="flex flex-wrap gap-1.5">
                {r.skills.map((s, si) => (
                  <span key={si} className="text-xs px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 font-medium">{s}</span>
                ))}
              </div>
              {/* Actions */}
              <div className="flex gap-2 pt-1 border-t border-gray-100">
                <button className="flex-1 py-1.5 rounded-lg text-xs font-medium text-[#010073] border border-[#010073]/20 hover:bg-[#010073]/5 transition-colors">View CV</button>
                <button className="flex-1 py-1.5 rounded-lg text-xs font-medium text-white hover:opacity-90 transition-colors" style={{ backgroundColor: "#0dc74b" }}>Shortlist</button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="h-screen w-full flex overflow-hidden bg-background" style={{ fontFamily: "Montserrat, sans-serif" }}>

      {/* ════════ SIDEBAR ════════ */}
      <aside className={`${sidebarOpen ? "w-64" : "w-0"} flex-shrink-0 bg-sidebar border-r border-border transition-all duration-300 overflow-hidden flex flex-col`}>
        <div className="flex items-center justify-between px-3 pt-4 pb-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 logo-vibrant" style={{ background: "linear-gradient(135deg, var(--primary), #0dc74b)" }}>
            <span className="text-white text-xs" style={{ fontFamily: "Squada One, sans-serif" }}>A</span>
          </div>
          <button onClick={handleNewChat} title="New chat" className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-200 rounded-lg transition-colors">
            <PenSquare className="w-[18px] h-[18px]" />
          </button>
        </div>
        <div className="px-2 pb-2">
          <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-500 hover:bg-gray-200 rounded-lg transition-colors">
            <Search className="w-4 h-4" /><span>Search chats</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 space-y-4">
          {todayChats.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 px-3 py-1 mt-2">Today</p>
              {todayChats.map((chat) => (
                <button key={chat.id} onClick={() => handleSelectChat(chat.id)} className={`w-full text-left px-3 py-2 rounded-lg hover:bg-sidebar-accent/50 transition-colors ${currentChatId === chat.id ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground"}`}>
                  <p className="text-sm truncate">{chat.title}</p>
                </button>
              ))}
            </div>
          )}
          {olderChats.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 px-3 py-1 mt-2">Previous 7 Days</p>
              {olderChats.map((chat) => (
                <button key={chat.id} onClick={() => handleSelectChat(chat.id)} className={`w-full text-left px-3 py-2 rounded-lg hover:bg-sidebar-accent/50 transition-colors ${currentChatId === chat.id ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground"}`}>
                  <p className="text-sm truncate">{chat.title}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-2 pb-2">
          <button onClick={() => setUploadModalOpen(true)} className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer hover:opacity-90" style={{ backgroundColor: "#0dc74b", color: "#fff" }}>
            <Upload className="w-4 h-4" /><span>Upload data</span>
          </button>
        </div>
        <div className="p-2 border-t border-gray-200 mt-auto">
          <Dialog.Root open={personalizationOpen} onOpenChange={setPersonalizationOpen}>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="w-full flex items-center justify-between px-3 py-2 hover:bg-gray-200 rounded-lg transition-colors outline-none">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white font-medium text-xs" style={{ backgroundColor: "#010073" }}>
                      {currentUser ? getUserInitials(currentUser.name) : "U"}
                    </div>
                    <span className="text-sm text-gray-700 font-medium truncate">
                      {currentUser ? currentUser.name : "User"}
                    </span>
                  </div>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="start" side="top" className="z-50 w-64 bg-popover rounded-xl shadow-[0_4px_24px_rgba(0,0,0,0.1)] border border-border p-2 text-sm font-medium text-popover-foreground" sideOffset={8}>
                  <DropdownMenu.Item className="px-3 py-2 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3 text-gray-900">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white font-medium text-xs" style={{ backgroundColor: "#010073" }}>
                      {currentUser ? getUserInitials(currentUser.name) : "U"}
                    </div>
                    <span className="font-medium">{currentUser ? currentUser.name : "User"}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="h-px bg-gray-100 my-1.5 mx-2" />
                  <Dialog.Trigger asChild>
                    <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                      <Sparkles className="w-4 h-4 text-gray-600" /><span>Personalization</span>
                    </DropdownMenu.Item>
                  </Dialog.Trigger>
                  <DropdownMenu.Item onSelect={() => setProfileModalOpen(true)} className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                    <User className="w-4 h-4 text-gray-600" /><span>Profile</span>
                  </DropdownMenu.Item>

                  <DropdownMenu.Separator className="h-px bg-gray-100 my-1.5 mx-2" />
                  <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                    <HelpCircle className="w-4 h-4 text-gray-600" /><span>Help</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={() => { localStorage.removeItem('user'); handleLogout(); }} className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3 text-gray-700">
                    <LogOut className="w-4 h-4 text-gray-600" /><span>Log out</span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 bg-black/40 z-[100]" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-xl z-[101] flex flex-col focus:outline-none" style={{ fontFamily: "sans-serif" }}>
                <div className="px-6 py-5 flex items-center justify-between sticky top-0 bg-white rounded-t-2xl z-10">
                  <Dialog.Title className="text-xl font-semibold text-gray-900">Personalization</Dialog.Title>
                  <Dialog.Description className="sr-only">Customize your chat personalization settings.</Dialog.Description>
                  <Dialog.Close className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"><X className="w-5 h-5" /></Dialog.Close>
                </div>
                <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-8 text-[15px]">

                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1 max-w-[80%]">
                        <label className="font-medium text-gray-900">Fast answers</label>
                        <p className="text-sm text-gray-500">globalerp can sometimes use its general knowledge to give fast, in-depth answers.</p>
                      </div>
                      <Switch.Root
                        checked={personalization.fastAnswers}
                        onCheckedChange={(checked) => updatePersonalizationState({ fastAnswers: checked })}
                        className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-[#0dc74b] outline-none cursor-pointer"
                      >
                        <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                      </Switch.Root>
                    </div>

                  </div>
                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <h3 className="text-lg font-medium text-gray-900">About you</h3>
                    <div className="space-y-2">
                      <label className="text-gray-900">Nickname</label>
                      <input
                        type="text"
                        value={personalization.aboutMe.nickname}
                        onChange={(e) => updatePersonalizationState({ aboutMe: { ...personalization.aboutMe, nickname: e.target.value } })}
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300"
                        placeholder="What should globalerp call you?"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-gray-900">Occupation</label>
                      <input
                        type="text"
                        value={personalization.aboutMe.occupation}
                        onChange={(e) => updatePersonalizationState({ aboutMe: { ...personalization.aboutMe, occupation: e.target.value } })}
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300"
                        placeholder="Home daycare manager"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-gray-900">More about you</label>
                      <textarea
                        value={personalization.aboutMe.moreAboutMe}
                        onChange={(e) => updatePersonalizationState({ aboutMe: { ...personalization.aboutMe, moreAboutMe: e.target.value } })}
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300 resize-none min-h-[60px]"
                        placeholder="Interests, values, or preferences to keep in mind"
                      />
                    </div>
                  </div>
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-medium text-gray-900">Memory</h3>
                        <div className="w-4 h-4 rounded-full border border-gray-400 flex items-center justify-center text-gray-400 text-xs font-serif">?</div>
                      </div>
                      <button className="px-4 py-1.5 rounded-full border border-gray-200 text-sm font-medium hover:bg-gray-50">Manage</button>
                    </div>
                    <div className="space-y-6 border-b border-gray-100 pb-6">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 max-w-[80%]"><label className="text-gray-900">Reference saved memories</label><p className="text-sm text-gray-500">Let globalerp save and use memories when responding.</p></div>
                        <Switch.Root
                          checked={personalization.memory.saveMemories}
                          onCheckedChange={(checked) => updatePersonalizationState({ memory: { ...personalization.memory, saveMemories: checked } })}
                          className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-[#0dc74b] outline-none cursor-pointer"
                        >
                          <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                        </Switch.Root>
                      </div>
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 max-w-[80%]"><label className="text-gray-900">Reference chat history</label><p className="text-sm text-gray-500">Let globalerp reference all previous conversations when responding.</p></div>
                        <Switch.Root
                          checked={personalization.memory.referenceHistory}
                          onCheckedChange={(checked) => updatePersonalizationState({ memory: { ...personalization.memory, referenceHistory: checked } })}
                          className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-[#0dc74b] outline-none cursor-pointer"
                        >
                          <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                        </Switch.Root>
                      </div>
                    </div>
                    <p className="text-sm text-gray-500">globalerp may use Memory to personalize queries to search providers, such as Bing. <a href="#" className="underline hover:text-gray-700">Learn more</a></p>
                  </div>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </aside>

      {/* ════════ UPLOAD DATA MODAL ════════ */}
      {uploadModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm" onClick={() => setUploadModalOpen(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground">Upload Data</h2>
              <button onClick={() => setUploadModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              {(departmentLabel === "Admin"
                ? [{ label: "Relieving Form", icon: "📄" }, { label: "Asset Management Form", icon: "💻" }]
                : departmentLabel === "HR"
                  ? [{ label: "Upload Company Policy", icon: "🏢" }, { label: "Upload Resumes", icon: "👤" }, { label: "Internal Issue Form", icon: "📋" }]
                  : [{ label: "Upload PDF", icon: "📕" }, { label: "Upload PPT / PPTX", icon: "📊" }, { label: "Upload DOCX", icon: "📘" }, { label: "Upload Image", icon: "🖼️" }, { label: "Upload Excel / Spreadsheet", icon: "📗" }, { label: "Add new person to project", icon: "🧑‍💼" }]
              ).map(({ label, icon }) => (
                <button key={label} onClick={() => {
                  if (label === "Add new person to project") { setUploadModalOpen(false); setAddPersonFormOpen(true); }
                  else if (label === "Asset Management Form" && departmentLabel === "Admin") { setUploadModalOpen(false); navigate("/asset-management"); }
                  else if (label === "Relieving Form" && departmentLabel === "Admin") { setUploadModalOpen(false); setRelievingFormOpen(true); }
                  else if (label === "Offer Letter Template" && departmentLabel === "Admin") { setUploadModalOpen(false); setOfferLetterFormOpen(true); }
                  else if (label === "Asset Management Form" && selectedDept === "Admin") { setUploadModalOpen(false); navigate("/asset-management"); }

                  else if (label === "Relieving Form" && selectedDept === "Admin") { setUploadModalOpen(false); setRelievingFormOpen(true); }
                  else if (label === "Offer Letter Template" && selectedDept === "Admin") { setUploadModalOpen(false); setOfferLetterFormOpen(true); }                  else if (label === "Upload Company Policy" || label === "Upload Resumes") { setUploadModalOpen(false); setGenericUploadTitle(label); setGenericUploadOpen(true); }
                  else if (label === "Internal Issue Form") { setUploadModalOpen(false); setInternalIssueFormOpen(true); }
                }} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-border hover:border-primary/50 hover:bg-primary/10 transition-colors text-left text-sm font-medium text-foreground">
                  <span className="text-base">{icon}</span>{label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}



      {/* ════════ GENERIC UPLOAD MODAL ════════ */}
      {genericUploadOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm" onClick={() => setGenericUploadOpen(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground">{genericUploadTitle}</h2>
              <button onClick={() => setGenericUploadOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setGenericUploadOpen(false); }} className="space-y-4">
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer relative bg-secondary/30">
                <input type="file" multiple className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-medium text-foreground mb-1">Click to upload or drag and drop</p>
                <p className="text-xs text-muted-foreground">PDF, DOCX, XLSX up to 10MB</p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setGenericUploadOpen(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#0dc74b" }}>Upload</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════ INTERNAL ISSUE FORM ════════ */}
      {internalIssueFormOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm" onClick={() => setInternalIssueFormOpen(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground">Internal Issue Form</h2>
              <button onClick={() => setInternalIssueFormOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setInternalIssueFormOpen(false); }} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Employee Name</label>
                <input type="text" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter employee name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Issue Type</label>
                <select required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm">
                  <option value="">Select issue type</option>
                  <option>Payroll / Salary</option><option>Hardware / IT</option><option>Workplace Incident</option><option>Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Description</label>
                <textarea required rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm resize-none" placeholder="Please describe the issue..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setInternalIssueFormOpen(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#0dc74b" }}>Submit Issue</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════ ADD NEW PERSON FORM ════════ */}
      {addPersonFormOpen && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center" onClick={() => setAddPersonFormOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Add New Person to Project</h2>
              <button onClick={() => setAddPersonFormOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setAddPersonFormOpen(false); }} className="space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label><input type="text" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter full name" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Role / Title</label><input type="text" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter role or title" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Email Address</label><input type="email" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter email address" /></div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Project Access Level</label>
                <select required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm bg-white">
                  <option value="">Select access level...</option><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setAddPersonFormOpen(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#0dc74b" }}>Add Person</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════ ASSET MANAGEMENT FORM ════════ */}
      {assetFormOpen && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4 overflow-y-auto" onClick={() => {
          setAssetFormOpen(false);
          setItAssetFormData(initialItAssetData);
          setGeneralAssetFormData(initialGeneralAssetData);
        }}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl my-auto p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-primary">Asset Management Form</h2>
              <button onClick={() => {
                setAssetFormOpen(false);
                setItAssetFormData(initialItAssetData);
                setGeneralAssetFormData(initialGeneralAssetData);
              }} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>

            <div className="flex gap-2 mb-5">
              <button
                type="button"
                onClick={() => setAssetFormTab("Asset")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors border ${assetFormTab === "Asset" ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
              >
                Asset
              </button>
              <button
                type="button"
                onClick={() => setAssetFormTab("IT Asset")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors border ${assetFormTab === "IT Asset" ? "bg-[#0dc74b] text-white border-[#0dc74b]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
              >
                IT Asset
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              const existingRaw = localStorage.getItem("itAssetAssignments");
              const existing = existingRaw ? JSON.parse(existingRaw) : [];
              const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());

              const activeFormData = assetFormTab === "IT Asset" ? itAssetFormData : generalAssetFormData;

              existing.unshift({
                id,
                submittedAt: new Date().toISOString(),
                ...activeFormData,
              });
              localStorage.setItem("itAssetAssignments", JSON.stringify(existing));
              setAssetFormOpen(false);
              setItAssetFormData(initialItAssetData);
              setGeneralAssetFormData(initialGeneralAssetData);
            }} className="space-y-4">

              {assetFormTab === "IT Asset" && (
                <>
                  {/* Employee Details Section */}
                  <div className="bg-secondary/30 border border-border rounded-lg p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-primary mb-3">Employee Details</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Employee No.</label>
                        <input
                          type="text"
                          required
                          value={itAssetFormData.employeeId}
                          onChange={(e) => setItAssetFormData({ ...itAssetFormData, employeeId: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter Employee No."
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Employee Name</label>
                        <input
                          type="text"
                          required
                          value={itAssetFormData.employeeName}
                          onChange={(e) => setItAssetFormData({ ...itAssetFormData, employeeName: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter employee name"
                        />
                      </div>
                    </div>
                  </div>

                  {/* IT Assets Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#010073]">IT Assets to Assign</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setItAssetFormData({
                            ...itAssetFormData,
                            assets: [...itAssetFormData.assets, { assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", description: "", software: { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } } }]
                          });
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors hover:opacity-90"
                        style={{ backgroundColor: "#0dc74b" }}
                      >
                        <Plus className="w-4 h-4" />
                        Add Asset
                      </button>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                      {itAssetFormData.assets.map((asset, index) => (
                        <div key={index} className="bg-white border-2 border-gray-200 rounded-lg p-4 relative">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">IT Asset {index + 1}</span>
                            {itAssetFormData.assets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setItAssetFormData({
                                    ...itAssetFormData,
                                    assets: itAssetFormData.assets.filter((_, i) => i !== index)
                                  });
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                                title="Remove this asset"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset Name</label>
                              <select
                                required
                                value={asset.assetName}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].assetName = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                              >
                                <option value="">Select an asset</option>
                                <option value="Laptop">Laptop</option>
                                <option value="Desktop">Desktop</option>
                                <option value="Mouse">Mouse</option>
                                <option value="Keyboard">Keyboard</option>
                                <option value="Monitor">Monitor</option>
                                <option value="Printer">Printer</option>
                                <option value="Scanner">Scanner</option>
                                <option value="Mobile">Mobile</option>
                                <option value="Tablet">Tablet</option>
                                <option value="Docking Station">Docking Station</option>
                                <option value="Headset">Headset</option>
                                <option value="UPS">UPS</option>
                                <option value="Network Switch">Network Switch</option>
                                <option value="Router">Router</option>
                                <option value="Server">Server</option>
                                <option value="External HDD">External HDD</option>
                                <option value="Pendrive">Pendrive</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Model Name (Optional)</label>
                              <input
                                type="text"
                                value={asset.modelName}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].modelName = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm placeholder-gray-400"
                                placeholder="e.g. Dell Latitude 5420, HP ProBook"
                              />
                            </div>
                          </div>

                          {asset.assetName === "Laptop" && (
                            <div className="mt-4 p-4 border border-amber-200 bg-amber-50 rounded-lg">
                              <h4 className="text-sm font-semibold text-gray-800 mb-3">Software Requirements</h4>
                              <div className="grid grid-cols-1 gap-4">
                                {[
                                  { key: 'msOffice', label: 'MS Office' },
                                  { key: 'zwcad', label: 'ZWCAD' },
                                  { key: 'msp', label: 'MSP' },
                                  { key: 'revit', label: 'Revit' }
                                ].map((sw) => (
                                  <div key={sw.key} className="flex flex-col gap-2">
                                    <label className="flex items-center gap-2 text-sm text-gray-700 font-medium cursor-pointer w-max">
                                      <input
                                        type="checkbox"
                                        checked={asset.software?.[sw.key]?.selected || false}
                                        onChange={(e) => {
                                          const updatedAssets = [...itAssetFormData.assets];
                                          if (!updatedAssets[index].software) {
                                            updatedAssets[index].software = { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } };
                                          }
                                          updatedAssets[index].software[sw.key].selected = e.target.checked;
                                          setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                        }}
                                        className="w-4 h-4 rounded border-gray-300 text-[#010073] focus:ring-[#010073] cursor-pointer"
                                      />
                                      {sw.label}
                                    </label>
                                    {asset.software?.[sw.key]?.selected && (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 ml-6">
                                        <input
                                          type="text"
                                          placeholder="Product Key"
                                          value={asset.software[sw.key].productKey}
                                          onChange={(e) => {
                                            const updatedAssets = [...itAssetFormData.assets];
                                            updatedAssets[index].software[sw.key].productKey = e.target.value;
                                            setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                          }}
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                                        />
                                        <input
                                          type="date"
                                          value={asset.software[sw.key].expiryDate}
                                          onChange={(e) => {
                                            const updatedAssets = [...itAssetFormData.assets];
                                            updatedAssets[index].software[sw.key].expiryDate = e.target.value;
                                            setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                          }}
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                                        />
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset ID</label>
                              <input
                                type="text"
                                required
                                value={asset.assetId}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].assetId = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                                placeholder="Enter unique asset ID"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Date Assigned</label>
                              <input
                                type="date"
                                required
                                value={asset.dateAssigned}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].dateAssigned = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Warranty(optional)</label>
                              <input
                                type="date"
                                required
                                value={asset.dateExpires}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].dateExpires = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                          </div>
                          <div className="mt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description (Optional)</label>
                            <textarea
                              value={asset.description}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].description = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm resize-none"
                              placeholder="Add any additional notes about this asset"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {assetFormTab === "Asset" && (
                <>
                  {/* Vendor Details Section */}
                  <div className="bg-secondary/30 border border-border rounded-lg p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-primary mb-3">Vendor Details</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Name</label>
                        <input
                          type="text"
                          value={generalAssetFormData.vendorName}
                          onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorName: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter vendor name"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Phone</label>
                        <input
                          type="text"
                          value={generalAssetFormData.vendorPhone}
                          onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorPhone: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter vendor phone"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Address</label>
                        <textarea
                          value={generalAssetFormData.vendorAddress}
                          onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorAddress: e.target.value })}
                          rows={3}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm resize-none placeholder-gray-400"
                          placeholder="Enter vendor office address..."
                        />
                      </div>
                    </div>
                  </div>

                  {/* General Assets Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#010073]">Assets to Assign</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setGeneralAssetFormData({
                            ...generalAssetFormData,
                            assets: [...generalAssetFormData.assets, { assetType: "", assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", maintenanceDate: "", description: "" }]
                          });
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors hover:opacity-90"
                        style={{ backgroundColor: "#0dc74b" }}
                      >
                        <Plus className="w-4 h-4" />
                        Add Asset
                      </button>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                      {generalAssetFormData.assets.map((asset, index) => (
                        <div key={index} className="bg-white border-2 border-gray-200 rounded-lg p-4 relative">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Asset {index + 1}</span>
                            {generalAssetFormData.assets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setGeneralAssetFormData({
                                    ...generalAssetFormData,
                                    assets: generalAssetFormData.assets.filter((_, i) => i !== index)
                                  });
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                                title="Remove this asset"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset Type</label>
                            <select
                              required
                              value={asset.assetType}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].assetType = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                            >
                              <option value="">Select Asset Type</option>
                              <option value="Appliance">Appliance</option>
                              <option value="Office Appliance">Office Appliance</option>
                              <option value="Office Equipment">Office Equipment</option>
                              <option value="Pantry Appliance">Pantry Appliance</option>
                              <option value="Electrical Appliance">Electrical Appliance</option>
                              <option value="Furniture">Furniture</option>
                              <option value="Electronics">Electronics</option>
                              <option value="IT Peripheral">IT Peripheral</option>
                              <option value="Machinery">Machinery</option>
                              <option value="Vehicle">Vehicle</option>
                              <option value="Safety Equipment">Safety Equipment</option>
                              <option value="Storage Equipment">Storage Equipment</option>
                              <option value="HVAC">HVAC</option>
                              <option value="Generator">Generator</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset Name</label>
                              <input
                                type="text"
                                required
                                value={asset.assetName}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].assetName = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                                placeholder="Enter asset name"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Model Name (Optional)</label>
                              <input
                                type="text"
                                value={asset.modelName}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].modelName = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm placeholder-gray-400"
                                placeholder="e.g. Godrej AC, Samsung Fridge"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset ID</label>
                              <input
                                type="text"
                                required
                                value={asset.assetId}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].assetId = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                                placeholder="Enter unique asset ID"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Date Assigned</label>
                              <input
                                type="date"
                                required
                                value={asset.dateAssigned}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].dateAssigned = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Warranty(optional)</label>
                              <input
                                type="date"
                                required
                                value={asset.dateExpires}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].dateExpires = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Maintenance Date</label>
                              <input
                                type="date"
                                value={asset.maintenanceDate}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].maintenanceDate = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                          </div>
                          <div className="mt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description (Optional)</label>
                            <textarea
                              value={asset.description}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].description = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm resize-none"
                              placeholder="Add any additional notes about this asset"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAssetFormOpen(false);
                    setItAssetFormData(initialItAssetData);
                    setGeneralAssetFormData(initialGeneralAssetData);
                  }}
                  className="flex-1 px-4 py-2.5 border border-[#010073] rounded-lg text-sm font-medium text-[#010073] hover:bg-blue-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90"
                  style={{ backgroundColor: "#010073" }}
                >
                  Assign {assetFormTab === "IT Asset" ? itAssetFormData.assets.length : generalAssetFormData.assets.length} Asset{(assetFormTab === "IT Asset" ? itAssetFormData.assets.length : generalAssetFormData.assets.length) > 1 ? 's' : ''}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ════════ ONBOARDING FORM ════════ */}
      <OnboardingFormModal open={onboardingFormOpen} onClose={() => setOnboardingFormOpen(false)} />

      {/* ════════ OFFER LETTER FORM ════════ */}
      {offerLetterFormOpen && (
        <OfferLetterForm
          onClose={() => setOfferLetterFormOpen(false)}
          onSubmit={(data) => {
            setOfferLetterData(data);
            setOfferLetterFormOpen(false);
          }}
        />
      )}

      {/* ════════ OFFER LETTER OUTPUT ════════ */}
      {offerLetterData && (
        <OfferLetterOutput
          data={offerLetterData}
          onClose={() => setOfferLetterData(null)}
        />
      )}

      {/* ════════ RELIEVING FORM ════════ */}
      {relievingFormOpen && (
        <RelievingForm
          onClose={() => setRelievingFormOpen(false)}
          onSubmit={(data) => {
            setRelievingData(data);
            setRelievingFormOpen(false);
          }}
        />
      )}

      {/* ════════ RELIEVING OUTPUT ════════ */}
      {relievingData && (
        <RelievingOutput
          data={relievingData}
          onClose={() => setRelievingData(null)}
        />
      )}

      {/* ════════ PROFILE MODAL ════════ */}
      {profileModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center" onClick={() => setProfileModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Employee Profile</h2>
              <button onClick={() => setProfileModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              <div className="flex justify-center mb-4">
                <div className="w-20 h-20 rounded-full flex items-center justify-center text-white font-semibold text-2xl" style={{ backgroundColor: "#010073" }}>
                  {currentUser ? getUserInitials(currentUser.name) : "SK"}
                </div>
              </div>
              {[
                { label: "Employee No.", value: currentUser?.employee_id ?? "—" },
                { label: "Name", value: currentUser?.name ?? "—" },
                { label: "Department", value: currentUser?.department_id ?? selectedDept },
                { label: "Email ID", value: currentUser?.email ?? "—" }
              ].map(({ label, value }) => (
                <div key={label}><label className="block text-sm font-medium text-gray-500 mb-1">{label}</label><p className="text-sm text-gray-900 font-medium">{value}</p></div>
              ))}
              <div className="pt-4 space-y-3">
                <button onClick={() => setProfileModalOpen(false)} className="w-full px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90" style={{ backgroundColor: "#0dc74b" }}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* ════════ MAIN PANEL ════════ */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        <header className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"><Menu className="w-5 h-5" /></button>
            <img src={isDark ? logoDark : logo} alt="Company Logo" className="h-9 w-auto" />
            <div className="relative flex items-center px-3 py-1.5 rounded-xl">
              <span className="text-foreground font-semibold" style={{ fontFamily: "Montserrat, sans-serif", fontSize: "1rem" }}>{departmentLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/hrms"
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
              style={{ backgroundColor: "#010073" }}
            >
              <Users className="w-4 h-4" />
              <span>HR System</span>
            </Link>
            {departmentLabel === "Admin" && (
              <Link
                to="/admin-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Admin Dashboard</span>
              </Link>
            )}
            {departmentLabel === "Export" && (
              <Link
                to="/export-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Export Dashboard</span>
              </Link>
            )}
            {departmentLabel === "Procurement" && (
              <Link
                to="/procurement-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Procurement Dashboard</span>
              </Link>
            )}
            {departmentLabel === "PMG" && (
              <Link
                to="/pmg-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>PMG Dashboard</span>
              </Link>
            )}
            {departmentLabel === "Structural" && (
              <Link
                to="/structural-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Structural Dashboard</span>
              </Link>
            )}
            {(departmentLabel === "Finance" || departmentLabel === "dept-fin" || departmentLabel === "dept-finance") && (
              <Link
                to="/finance-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Finance Dashboard</span>
              </Link>
            )}
            {(departmentLabel === "Architecture" || departmentLabel === "Architectural") && (
              <Link
                to="/architecture-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Architecture Dashboard</span>
              </Link>
            )}
            {departmentLabel === "Mechanical" && (
              <Link
                to="/mechanical-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Mechanical Dashboard</span>
              </Link>
            )}
            {departmentLabel === "Electrical" && (
              <Link
                to="/electrical-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Electrical Dashboard</span>
              </Link>
            )}
            {(departmentLabel === "Plumbing" || departmentLabel === "Plumbing & FF") && (
              <Link
                to="/plumbing-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Plumbing & FF Dashboard</span>
              </Link>
            )}
            <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors border border-transparent hover:border-border">
              <LogOut className="w-4 h-4" /><span className="hidden sm:inline">Logout</span>
            </button>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto" onClick={() => { setFileOptionsOpen(false); }}>
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center px-6 py-12">
              <div className="flex flex-col items-center mb-8">
                <span style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", fontSize: "2.5rem", letterSpacing: "0.05em", lineHeight: 1 }}>globalerp</span>
                <span style={{ fontFamily: "Montserrat, sans-serif", color: "#0dc74b", fontSize: "0.85rem", letterSpacing: "0.1em", marginTop: "4px", fontWeight: 600 }}>by company.ai</span>
              </div>
              <h1 className="text-4xl text-center mb-3" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)" }}>
                {(() => {
                  const hour = new Date().getHours();
                  const firstName = currentUser?.name?.split(" ")[0] || "";
                  const nameGreet = firstName ? `, ${firstName}` : "";
                  
                  if (hour >= 5 && hour < 12) return `Good Morning${nameGreet}! ☀️`;
                  if (hour >= 12 && hour < 17) return `Good Afternoon${nameGreet}! 🌤️`;
                  if (hour >= 17 && hour < 21) return `Good Evening${nameGreet}! 🌇`;
                  return `Hey${nameGreet}! 🌙`;
                })()}
              </h1>
              <p className="text-sm text-gray-400 mb-3 text-center max-w-xl">
                {(() => {
                  const msgs = [
                    "How can I assist you today? Ask me anything about employees, vendors, policies, or company data.",
                    "I'm here to help! Search for employee details, vendor info, or ask about company policies.",
                    "Ready to help — just type your query and I'll find the information you need.",
                    "What would you like to know? I can look up people, documents, and company records for you."
                  ];
                  return msgs[Math.floor(new Date().getMinutes() / 15) % msgs.length];
                })()}
              </p>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto py-8 px-4 space-y-8">
              {messages.map((message) => (
                <div key={message.id}>
                  {message.sender === "user" ? (
                    <div className="flex justify-end">
                      <div className="max-w-[70%] rounded-2xl px-4 py-3 text-sm leading-relaxed text-white" style={{ backgroundColor: "#010073" }}>
                        <p className="whitespace-pre-wrap">{message.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <p className="text-sm font-semibold" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", letterSpacing: "0.02em" }}>{departmentLabel} AI</p>
                      <div className="text-[15px] text-foreground leading-[1.75] react-markdown-container prose prose-invert max-w-none prose-p:leading-[1.75] prose-pre:bg-secondary prose-pre:p-0" style={{ fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif", fontWeight: 400, color: 'var(--foreground)' }}>
                        <ReactMarkdown 
                          remarkPlugins={[remarkGfm]}
                          components={{
                            table: ({ node, ...props }) => (
                              <div className="w-full overflow-x-auto rounded-xl border border-border shadow-sm bg-card my-5">
                                <table className="w-full text-[14px] border-collapse" style={{ fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }} {...props} />
                              </div>
                            ),
                            h1: ({ node, ...props }) => (
                              <h1 className="text-2xl font-bold text-foreground mt-4 mb-2" {...props} />
                            ),
                            h2: ({ node, ...props }) => (
                              <h2 className="text-xl font-bold text-foreground mt-4 mb-2" {...props} />
                            ),
                            h3: ({ node, ...props }) => (
                              <h3 className="text-lg font-semibold text-foreground mt-3 mb-1.5" {...props} />
                            ),
                            hr: ({ node, ...props }) => (
                              <hr className="my-4 border-border/50" {...props} />
                            ),
                            thead: ({ node, ...props }) => (
                              <thead style={{ backgroundColor: "#010073" }} {...props} />
                            ),
                            th: ({ node, ...props }) => (
                              <th className="px-4 py-3 text-left text-white font-medium whitespace-nowrap" style={{ fontFamily: "Montserrat, sans-serif" }} {...props} />
                            ),
                            tr: ({ node, ...props }) => (
                              <tr className="border-t border-border hover:bg-secondary transition-colors" {...props} />
                            ),
                            td: ({ node, ...props }) => (
                              <td className="px-4 py-3 align-middle text-foreground/80" {...props} />
                            ),
                            a: ({ node, href, children, ...props }) => {
                              const isMailto = href?.startsWith("mailto:");
                              const isTel = href?.startsWith("tel:");
                              return (
                                <a
                                  className={`hover:underline ${isMailto ? "text-blue-600" : isTel ? "text-green-600" : "text-primary"}`}
                                  href={href}
                                  target={isMailto || isTel ? "_self" : "_blank"}
                                  rel="noopener noreferrer"
                                  title={isMailto ? "Send email" : isTel ? "Call this number" : undefined}
                                  {...props}
                                >
                                  {isMailto && <span className="mr-1">✉️</span>}
                                  {isTel && <span className="mr-1">📞</span>}
                                  {children}
                                </a>
                              );
                            },
                            p: ({ node, ...props }) => (
                              <p className="mb-3 leading-[1.75] text-[15px]" {...props} />
                            ),
                            ul: ({ node, ...props }) => (
                              <ul className="list-disc pl-6 mb-3 space-y-1" {...props} />
                            ),
                            ol: ({ node, ...props }) => (
                              <ol className="list-decimal pl-6 mb-3 space-y-1" {...props} />
                            ),
                            li: ({ node, ...props }) => (
                              <li className="text-[15px] leading-[1.7]" {...props} />
                            ),
                            strong: ({ node, ...props }) => (
                              <strong className="font-bold text-foreground" {...props} />
                            ),
                            em: ({ node, ...props }) => (
                              <em className="italic text-foreground/70" {...props} />
                            ),
                            blockquote: ({ node, ...props }) => (
                              <blockquote className="border-l-4 border-primary/30 pl-4 py-1 my-3 text-foreground/80 italic" {...props} />
                            ),
                            code: ({ node, className, children, ...props }) => {
                              const isInline = !className;
                              return isInline ? (
                                <code className="bg-secondary/80 text-foreground px-1.5 py-0.5 rounded text-[13px] font-mono" {...props}>{children}</code>
                              ) : (
                                <code className={className} {...props}>{children}</code>
                              );
                            },
                            img: ({ node, alt, src, ...props }) => {
                              const isProfilePhoto = alt?.toLowerCase().includes("photo");
                              return isProfilePhoto ? (
                                <div className="my-4 flex flex-col items-start">
                                  <img
                                    src={src}
                                    alt={alt || "Photo"}
                                    className="w-28 h-28 rounded-full object-cover border-4 shadow-lg"
                                    style={{ borderColor: "#010073" }}
                                    {...props}
                                  />
                                  {alt && alt !== "Photo" && (
                                    <span className="text-xs text-gray-500 mt-1.5 font-medium">{alt}</span>
                                  )}
                                </div>
                              ) : (
                                <img
                                  src={src}
                                  alt={alt || "Image"}
                                  className="max-w-full rounded-xl my-4 shadow-sm object-contain"
                                  {...props}
                                />
                              );
                            }
                          }}
                        >
                          {(() => {
                            let text = message.text || "";
                            // Auto-link emails: convert plain emails to [email](mailto:email)
                            text = text.replace(
                              /(?<!\[)(?<!\(mailto:)\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b(?!\))/g,
                              "[$1](mailto:$1)"
                            );
                            // Auto-link phone numbers: convert 10+ digit numbers to [phone](tel:phone)
                            // Matches formats: 9876543210, +91 9876543210, +91-987-654-3210, 883-949-7368
                            text = text.replace(
                              /(?<!\[)(?<!\(tel:)(?<![A-Za-z\d])(\+?\d[\d\s\-]{8,14}\d)(?![A-Za-z\d])(?!\))/g,
                              (match) => {
                                const digits = match.replace(/[\s\-]/g, "");
                                if (digits.length >= 10 && digits.length <= 15) {
                                  return `[${match}](tel:${digits})`;
                                }
                                return match;
                              }
                            );
                            return text;
                          })()}
                        </ReactMarkdown>
                      </div>

                      {/* Table */}
                      {message.tableData && !message.showPortalLinks && (
                        <div className="flex flex-col gap-2">
                          <div className="w-full overflow-x-auto rounded-xl border border-border shadow-sm bg-card">
                            <table className="w-full text-sm border-collapse">
                              <tbody>
                                {message.tableData.headers.map((h, i) => (
                                  <tr key={i} className="border-t border-border hover:bg-secondary transition-colors" style={{ backgroundColor: i % 2 === 0 ? "transparent" : "var(--secondary)" }}>
                                    <th className="px-4 py-3 text-left text-white font-medium whitespace-nowrap w-1/3 border-r border-border" style={{ backgroundColor: "#010073", fontFamily: "Montserrat, sans-serif" }}>
                                      {h}
                                    </th>
                                    {message.tableData!.rows.map((row, ri) => {
                                      const cell = row[i];
                                      const headerLabel = h;
                                      const rawRow = message.tableData?.rawRows?.[ri] ?? [];
                                      const isEmployeeNameColumn = message.employeeTable && /^(employee name|name)$/i.test(headerLabel);
                                      const idColumnIndex = message.tableData?.headers.findIndex((hd) => /emp\s*no|empno|employee\s*number|employee\s*id|emp\s*id/i.test(hd)) ?? -1;
                                      const rawEmpId = idColumnIndex >= 0 ? rawRow[idColumnIndex] : null;
                                      const fallbackEmpId = idColumnIndex >= 0 ? row[idColumnIndex] : null;
                                      const empId = rawEmpId ?? fallbackEmpId;
                                      const safeEmpId = empId == null ? "" : String(empId).trim();

                                      return (
                                        <td key={ri} className="px-4 py-3 text-foreground whitespace-pre-wrap leading-relaxed max-w-[500px] break-words">

                                          {isEmployeeNameColumn && safeEmpId ? (
                                            <button
                                              type="button"
                                              className="font-medium hover:underline cursor-pointer transition-colors text-primary text-left"
                                              style={{ textDecoration: "underline" }}
                                              onClick={() =>
                                                navigate(`/employee/${encodeURIComponent(safeEmpId)}`, {
                                                  state: { fromChat: true, chatId: currentChatId ?? chatSessionId ?? null },
                                                })
                                              }
                                            >
                                              {formatCellData(formatCellData(cell))}
                                            </button>
                                          ) : (
                                            formatCellData(cell)
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex justify-end">
                            <TableExportMenu tableData={message.tableData} title={(message.text || "").split(".")[0] ?? "Export"} />
                          </div>
                        </div>
                      )}

                      {/* Diagram */}
                      {message.diagramType && <DiagramRenderer type={message.diagramType} />}

                      {/* Export Portal Links */}
                      {message.showPortalLinks && message.tableData && (
                        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {message.tableData.rows.map((row, idx) => {
                            const portalName = row[1];
                            const purpose = row[2];
                            const url = row[3];
                            const loginRequired = row[4];

                            return (
                              <div
                                key={idx}
                                className="p-4 bg-white border border-gray-200 rounded-xl hover:border-[#0dc74b] hover:shadow-md transition-all cursor-pointer group"
                                onClick={() => window.open(`https://${url}`, "_blank")}
                              >
                                <div className="flex items-start justify-between mb-2">
                                  <h4 className="text-sm font-semibold text-[#010073] group-hover:text-[#0dc74b] transition-colors line-clamp-2">
                                    {portalName}
                                  </h4>
                                  {loginRequired.includes("Yes") && (
                                    <span className="text-xs bg-[#010073] bg-opacity-10 text-[#010073] px-2 py-0.5 rounded-full whitespace-nowrap ml-2">
                                      🔐 Login
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-600 mb-3 line-clamp-2">
                                  {purpose}
                                </p>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-[#0dc74b] font-medium truncate">
                                    {url}
                                  </span>
                                  <svg
                                    className="w-4 h-4 text-gray-400 group-hover:text-[#0dc74b] transition-colors flex-shrink-0 ml-2"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                    />
                                  </svg>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Resume Cards */}
                      {message.resumeCards !== undefined && renderResumeCards(message.resumeCards)}




                      {/* Dashboard Navigation Button */}
                      {message.showVendorManagementButton && (
                        <div className="mt-4 flex gap-3">
                          <Link
                            to={selectedDept === "Admin" ? "/admin-dashboard" : selectedDept === "PMG" ? "/pmg-dashboard" : selectedDept === "Finance" ? "/finance-dashboard" : selectedDept === "Structural" ? "/structural-dashboard" : "/procurement-dashboard"}
                            className="inline-block px-6 py-3 rounded-lg text-white font-medium transition-all hover:shadow-lg"
                            style={{ backgroundColor: "#010073" }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#000055")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#010073")}
                          >
                            {selectedDept === "Admin" ? "Go to Admin Dashboard" : selectedDept === "PMG" ? "Go to PMG Dashboard" : selectedDept === "Finance" ? "Go to Finance Dashboard" : selectedDept === "Structural" ? "Go to Structural Dashboard" : "Go to Procurement Dashboard"}
                          </Link>
                        </div>
                      )}                    </div>
                  )}
                </div>
              ))}
              
              {isGenerating && (
                <div className="flex flex-col gap-3 animate-pulse">
                  <p className="text-sm font-semibold" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", letterSpacing: "0.02em" }}>{departmentLabel} AI</p>
                  <div className="flex space-x-1.5 items-center bg-secondary w-16 h-8 rounded-2xl px-4">
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Stop Button */}
        {isGenerating && (
          <div className="flex justify-center -mb-2 z-10 relative">
            <button
              onClick={handleStopGeneration}
              className="flex items-center gap-2 px-4 py-1.5 bg-white border border-gray-300 rounded-full shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <div className="w-2.5 h-2.5 bg-gray-700 rounded-sm"></div>
              Stop generating
            </button>
          </div>
        )}

        {/* Input Area */}
        <div className="px-4 pb-5 pt-2" onClick={() => { setFileOptionsOpen(false); }}>
          {["Architecture", "Structural", "Mechanical", "Electrical", "Plumbing"].includes(departmentLabel) && (
            <div className="max-w-4xl mx-auto mb-3">
              <div className="flex flex-wrap gap-2">
                {["ACI", "BS Codes_Str", "Euro Codes", "IS CODE 2", "sp-7"].map(folder => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setStructuralCollection(folder === structuralCollection ? null : folder)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                      structuralCollection === folder
                        ? "bg-primary text-white shadow-md"
                        : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 hover:border-primary/50"
                    }`}
                    style={structuralCollection === folder ? { backgroundColor: "#0dc74b" } : undefined}
                  >
                    <svg className="w-4 h-4 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M2 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                    </svg>
                    {folder}
                  </button>
                ))}
              </div>
            </div>
          )}
          <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto">
            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2 px-1">
                {attachedFiles.map((file, index) => {
                  const status = uploadingFiles[file.name];
                  return (
                    <div
                      key={index}
                      className={[
                        "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border transition-all",
                        status === "uploading"
                          ? "bg-blue-50 border-blue-200 text-blue-700"
                          : status === "done"
                          ? "bg-green-50 border-green-200 text-green-700"
                          : status === "error"
                          ? "bg-red-50 border-red-200 text-red-700"
                          : "bg-gray-100 border-gray-200 text-gray-700",
                      ].join(" ")}
                    >
                      {status === "uploading" ? (
                        <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                      ) : status === "done" ? (
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                      ) : status === "error" ? (
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      ) : (
                        <Paperclip className="w-3 h-3" />
                      )}
                      <span className="max-w-[140px] truncate font-medium">{file.name}</span>
                      {status === "uploading" && <span className="opacity-70">Indexing…</span>}
                      {status === "done" && <span className="opacity-70">Indexed ✓</span>}
                      {status === "error" && <span className="opacity-70">Failed</span>}
                      <button
                        type="button"
                        onClick={() => removeFile(index)}
                        className="ml-1 opacity-60 hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex items-end border border-gray-300 rounded-full bg-white shadow-sm focus-within:border-gray-400 transition-colors pl-2 pr-3 py-1.5 relative">
              <div className="flex items-center flex-shrink-0 self-end mb-0.5 relative">
                <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" />
                <input ref={pdfInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept=".pdf" />
                <input ref={docsInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept=".doc,.docx" />
                <input ref={imageInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept="image/*" />
                <input ref={pptInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept=".ppt,.pptx" />
                <button type="button" onClick={(e) => { e.stopPropagation(); setFileOptionsOpen(!fileOptionsOpen); }} title="Attach files" className="w-9 h-9 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors">
                    <Plus className="w-5 h-5" />
                  </button>
                  {fileOptionsOpen && (
                    <div className="absolute bottom-full left-0 mb-2 w-52 bg-white border border-gray-200 rounded-xl shadow-lg z-50 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                      {/* Header */}
                      <div className="px-4 py-2.5 border-b border-gray-100 flex items-center gap-2">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Index to AI</span>
                        <span
                          title="Python RAG backend status"
                          className={[
                            "ml-auto w-2 h-2 rounded-full flex-shrink-0",
                            ragOnline === true ? "bg-green-400 animate-pulse" : ragOnline === false ? "bg-red-400" : "bg-yellow-400 animate-pulse",
                          ].join(" ")}
                        />
                      </div>
                      {[
                        { icon: "📕", label: "Upload PDF", ref: pdfInputRef },
                        { icon: "📘", label: "Upload DOCX", ref: docsInputRef },
                        { icon: "📊", label: "Upload Excel / CSV", ref: fileInputRef },
                        { icon: "📝", label: "Upload TXT / MD", ref: fileInputRef },
                      ].map(({ icon, label, ref }) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => { ref.current?.click(); setFileOptionsOpen(false); }}
                          className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3 transition-colors"
                        >
                          <span className="text-base">{icon}</span>
                          <span>{label}</span>
                        </button>
                      ))}
                      <div className="px-4 py-2 border-t border-gray-100">
                        <p className="text-xs text-gray-400">Files are chunked &amp; indexed into your AI knowledge base.</p>
                      </div>
                    </div>
                  )}
                </div>
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendMessage(e as unknown as React.FormEvent); } }}
                placeholder="Ask anything..."
                rows={1}
                className="flex-1 px-3 py-1.5 resize-none outline-none bg-transparent text-[15px] text-foreground placeholder-gray-400 self-center leading-relaxed"
                style={{ maxHeight: "150px", fontFamily: "Montserrat, sans-serif" }}
              />
              <div className="flex items-center pl-1 flex-shrink-0 self-end mb-0.5">
                <button type="submit" disabled={!inputValue.trim() && attachedFiles.length === 0} className="w-9 h-9 flex items-center justify-center rounded-full text-white transition-all disabled:opacity-25" style={{ backgroundColor: inputValue.trim() || attachedFiles.length > 0 ? "#010073" : "#e5e7eb" }} title="Send">
                  <ArrowUp className="w-5 h-5" />
                </button>
              </div>
            </div>
            <p className="text-center text-xs text-gray-400 mt-2">Company AI can make mistakes. Please verify important information.</p>
          </form>
        </div>
      </div>
    </div>
  );
}

