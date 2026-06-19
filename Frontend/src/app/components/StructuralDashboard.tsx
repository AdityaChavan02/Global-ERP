import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router";
import {
  Building2,
  ChevronRight,
  Search,
  X,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Activity,
  Users,
  BarChart2,
  Layers,
  HardHat,
  Wrench,
  ClipboardList,
  Download,
  Plus,
  Eye,
  Filter,
  RefreshCw,
  MessageSquare,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
interface StructuralProject {
  id: string;
  projectName: string;
  location: string;
  type: string;
  status: "Active" | "On Hold" | "Completed" | "Review";
  progress: number;
  startDate: string;
  endDate: string;
  engineer: string;
  budget: string;
  priority: "High" | "Medium" | "Low";
}

interface DrawingRecord {
  id: string;
  drawingNo: string;
  title: string;
  revision: string;
  type: string;
  status: "Approved" | "Under Review" | "Superseded" | "Draft";
  uploadedBy: string;
  date: string;
}

interface InspectionLog {
  id: string;
  projectName: string;
  inspectionType: string;
  result: "Pass" | "Fail" | "Conditional";
  inspector: string;
  date: string;
  notes: string;
}

interface MaterialItem {
  id: string;
  materialName: string;
  grade: string;
  quantity: string;
  unit: string;
  supplier: string;
  deliveryDate: string;
  status: "Delivered" | "In Transit" | "Ordered" | "Pending";
}

// ─── Demo Data ────────────────────────────────────────────────────────────────
const demoProjects: StructuralProject[] = [
  { id: "SP001", projectName: "Global-ERP Tower Block-A Foundation", location: "Mumbai", type: "Foundation", status: "Active", progress: 72, startDate: "2025-11-01", endDate: "2026-09-30", engineer: "Arjun Mehta", budget: "₹4.2 Cr", priority: "High" },
  { id: "SP002", projectName: "Industrial Warehouse Steel Frame", location: "Pune", type: "Steel Frame", status: "Active", progress: 48, startDate: "2026-01-15", endDate: "2026-12-31", engineer: "Priya Sharma", budget: "₹2.8 Cr", priority: "High" },
  { id: "SP003", projectName: "Flyover Deck Widening — NH48", location: "Bengaluru", type: "Bridge", status: "Review", progress: 91, startDate: "2025-06-01", endDate: "2026-07-15", engineer: "Suresh Nair", budget: "₹7.1 Cr", priority: "High" },
  { id: "SP004", projectName: "Residential Complex RCC Frame", location: "Hyderabad", type: "RCC Frame", status: "Active", progress: 33, startDate: "2026-03-01", endDate: "2027-02-28", engineer: "Kavita Rao", budget: "₹3.5 Cr", priority: "Medium" },
  { id: "SP005", projectName: "Retaining Wall & Slope Stability", location: "Chennai", type: "Geotechnical", status: "Completed", progress: 100, startDate: "2025-04-01", endDate: "2026-01-31", engineer: "Deepak Singh", budget: "₹1.2 Cr", priority: "Low" },
  { id: "SP006", projectName: "Metro Station Roof Truss", location: "Delhi", type: "Roof Truss", status: "On Hold", progress: 20, startDate: "2026-05-01", endDate: "2027-01-31", engineer: "Rahul Verma", budget: "₹5.6 Cr", priority: "Medium" },
];

const demoDrawings: DrawingRecord[] = [
  { id: "DWG001", drawingNo: "STR-FDN-001-R3", title: "Foundation Plan — Block A", revision: "R3", type: "Foundation", status: "Approved", uploadedBy: "Arjun Mehta", date: "2026-05-12" },
  { id: "DWG002", drawingNo: "STR-FRM-002-R1", title: "Steel Frame Elevation — Warehouse", revision: "R1", type: "Frame", status: "Under Review", uploadedBy: "Priya Sharma", date: "2026-06-01" },
  { id: "DWG003", drawingNo: "STR-BRG-003-R2", title: "Flyover Deck Section Details", revision: "R2", type: "Bridge", status: "Approved", uploadedBy: "Suresh Nair", date: "2026-04-22" },
  { id: "DWG004", drawingNo: "STR-RCC-004-R0", title: "RCC Beam Layout — Floor 3", revision: "R0", type: "RCC", status: "Draft", uploadedBy: "Kavita Rao", date: "2026-06-17" },
  { id: "DWG005", drawingNo: "STR-RET-005-R4", title: "Retaining Wall Section A-A", revision: "R4", type: "Retaining", status: "Approved", uploadedBy: "Deepak Singh", date: "2026-01-10" },
  { id: "DWG006", drawingNo: "STR-TRS-006-R0", title: "Metro Roof Truss Isometric", revision: "R0", type: "Truss", status: "Draft", uploadedBy: "Rahul Verma", date: "2026-06-18" },
];

const demoInspections: InspectionLog[] = [
  { id: "INS001", projectName: "Global-ERP Tower Block-A Foundation", inspectionType: "Concrete Pour", result: "Pass", inspector: "QC Team Alpha", date: "2026-06-10", notes: "M40 concrete, cube strength 48 MPa — satisfactory." },
  { id: "INS002", projectName: "Industrial Warehouse Steel Frame", inspectionType: "Weld Quality", result: "Conditional", inspector: "QC Team Beta", date: "2026-06-14", notes: "Minor undercut on column flange — rectification required within 7 days." },
  { id: "INS003", projectName: "Flyover Deck Widening", inspectionType: "Pre-stress Check", result: "Pass", inspector: "Third Party Agency", date: "2026-06-08", notes: "All tendons tensioned to 80% UTS — compliant." },
  { id: "INS004", projectName: "Residential Complex RCC Frame", inspectionType: "Reinforcement Check", result: "Fail", inspector: "QC Team Alpha", date: "2026-06-16", notes: "Cover to main bars non-conforming — rework ordered." },
  { id: "INS005", projectName: "Metro Station Roof Truss", inspectionType: "Shop Drawing Review", result: "Pass", inspector: "Senior Engineer", date: "2026-06-05", notes: "Drawings approved with minor comments addressed." },
];

const demoMaterials: MaterialItem[] = [
  { id: "MAT001", materialName: "TMT Fe500D Bars", grade: "Fe500D", quantity: "120", unit: "MT", supplier: "SAIL Steel", deliveryDate: "2026-06-22", status: "In Transit" },
  { id: "MAT002", materialName: "Structural Steel IS 2062", grade: "E350", quantity: "85", unit: "MT", supplier: "Tata Steel", deliveryDate: "2026-06-25", status: "Ordered" },
  { id: "MAT003", materialName: "Ready Mix Concrete M40", grade: "M40", quantity: "450", unit: "cum", supplier: "ACC RMC", deliveryDate: "2026-06-20", status: "Delivered" },
  { id: "MAT004", materialName: "Anchor Bolts M24×600", grade: "Gr 8.8", quantity: "320", unit: "Nos", supplier: "Fasteners India", deliveryDate: "2026-07-01", status: "Pending" },
  { id: "MAT005", materialName: "H-Beam 250×250×9×14", grade: "IS 12778", quantity: "42", unit: "MT", supplier: "JSPL", deliveryDate: "2026-06-28", status: "Ordered" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function statusBadge(status: string) {
  const map: Record<string, string> = {
    Active: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    Completed: "bg-blue-100 text-blue-700 border border-blue-200",
    "On Hold": "bg-amber-100 text-amber-700 border border-amber-200",
    Review: "bg-purple-100 text-purple-700 border border-purple-200",
    Approved: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    "Under Review": "bg-amber-100 text-amber-700 border border-amber-200",
    Superseded: "bg-gray-100 text-gray-500 border border-gray-200",
    Draft: "bg-slate-100 text-slate-600 border border-slate-200",
    Pass: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    Fail: "bg-red-100 text-red-700 border border-red-200",
    Conditional: "bg-amber-100 text-amber-700 border border-amber-200",
    Delivered: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    "In Transit": "bg-blue-100 text-blue-700 border border-blue-200",
    Ordered: "bg-purple-100 text-purple-700 border border-purple-200",
    Pending: "bg-amber-100 text-amber-700 border border-amber-200",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide ${map[status] ?? "bg-gray-100 text-gray-500"}`}>
      {status}
    </span>
  );
}

function priorityDot(priority: string) {
  const c = { High: "bg-red-500", Medium: "bg-amber-400", Low: "bg-emerald-500" }[priority] ?? "bg-gray-400";
  return <span className={`inline-block w-2 h-2 rounded-full ${c} mr-1.5`} />;
}

function ProgressBar({ value }: { value: number }) {
  const color = value === 100 ? "bg-emerald-500" : value >= 60 ? "bg-[#010073]" : value >= 30 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
      <div className={`h-1.5 rounded-full transition-all ${color}`} style={{ width: `${value}%` }} />
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className={`bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-start gap-4`}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
type Tab = "projects" | "drawings" | "inspections" | "materials";

export default function StructuralDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>("projects");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [lastRefresh] = useState(new Date().toLocaleTimeString());

  // Derived counts
  const activeProjects = demoProjects.filter((p) => p.status === "Active").length;
  const pendingInspections = demoInspections.filter((i) => i.result === "Conditional" || i.result === "Fail").length;
  const approvedDrawings = demoDrawings.filter((d) => d.status === "Approved").length;
  const inTransitMaterials = demoMaterials.filter((m) => m.status === "In Transit" || m.status === "Ordered").length;

  // ── Filtered projects ──
  const filteredProjects = useMemo(() => {
    return demoProjects.filter((p) => {
      const q = search.toLowerCase();
      const matchSearch = !q || p.projectName.toLowerCase().includes(q) || p.location.toLowerCase().includes(q) || p.engineer.toLowerCase().includes(q);
      const matchStatus = statusFilter === "All" || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [search, statusFilter]);

  // ── Filtered drawings ──
  const filteredDrawings = useMemo(() => {
    const q = search.toLowerCase();
    return demoDrawings.filter((d) => {
      const matchSearch = !q || d.drawingNo.toLowerCase().includes(q) || d.title.toLowerCase().includes(q);
      const matchStatus = statusFilter === "All" || d.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [search, statusFilter]);

  // ── Filtered inspections ──
  const filteredInspections = useMemo(() => {
    const q = search.toLowerCase();
    return demoInspections.filter((i) => {
      const matchSearch = !q || i.projectName.toLowerCase().includes(q) || i.inspectionType.toLowerCase().includes(q);
      const matchStatus = statusFilter === "All" || i.result === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [search, statusFilter]);

  // ── Filtered materials ──
  const filteredMaterials = useMemo(() => {
    const q = search.toLowerCase();
    return demoMaterials.filter((m) => {
      const matchSearch = !q || m.materialName.toLowerCase().includes(q) || m.supplier.toLowerCase().includes(q);
      const matchStatus = statusFilter === "All" || m.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [search, statusFilter]);

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "projects", label: "Projects", icon: <Layers className="w-3.5 h-3.5" /> },
    { key: "drawings", label: "Drawing Register", icon: <FileText className="w-3.5 h-3.5" /> },
    { key: "inspections", label: "Inspections", icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { key: "materials", label: "Materials", icon: <Wrench className="w-3.5 h-3.5" /> },
  ];

  const statusOptions: Record<Tab, string[]> = {
    projects: ["Active", "On Hold", "Completed", "Review"],
    drawings: ["Approved", "Under Review", "Draft", "Superseded"],
    inspections: ["Pass", "Fail", "Conditional"],
    materials: ["Delivered", "In Transit", "Ordered", "Pending"],
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans selection:bg-[#010073] selection:text-white">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 bg-[#010073] border-b border-[#010073]/20 shadow-lg px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-white/10 backdrop-blur-md rounded-lg flex items-center justify-center shadow-inner border border-white/20">
              <HardHat className="w-5 h-5 text-blue-100" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white tracking-wide">Structural Dashboard</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-blue-200 text-[11px] font-medium uppercase tracking-wider">Structural Engineering</span>
                <ChevronRight className="w-3 h-3 text-blue-400/60" />
                <span className="text-blue-300 text-[11px] font-medium tracking-wide">Project Control Centre</span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-blue-200 text-[11px]">
            <RefreshCw className="w-3 h-3" />
            <span>Updated {lastRefresh}</span>
          </div>
          <Link to="/chat" className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg text-white text-xs font-semibold transition-all">
            <MessageSquare className="w-3.5 h-3.5" />
            Back to Chat
          </Link>
          <button className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg text-white text-xs font-semibold transition-all">
            <Download className="w-3.5 h-3.5" />
            Export Report
          </button>
          <button className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#010073] border border-white/20 rounded-lg text-xs font-bold hover:bg-blue-50 transition-all">
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-x-hidden p-6 lg:p-8">
        <div className="max-w-[1600px] mx-auto space-y-6">

          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={<Building2 className="w-5 h-5 text-[#010073]" />}
              label="Active Projects"
              value={activeProjects}
              sub="Across all site locations"
              color="bg-[#010073]/8"
            />
            <StatCard
              icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
              label="Approved Drawings"
              value={approvedDrawings}
              sub={`of ${demoDrawings.length} total drawings`}
              color="bg-emerald-50"
            />
            <StatCard
              icon={<AlertTriangle className="w-5 h-5 text-amber-600" />}
              label="Pending Actions"
              value={pendingInspections}
              sub="Inspection follow-ups required"
              color="bg-amber-50"
            />
            <StatCard
              icon={<Activity className="w-5 h-5 text-blue-600" />}
              label="Materials in Pipeline"
              value={inTransitMaterials}
              sub="Orders & transit combined"
              color="bg-blue-50"
            />
          </div>

          {/* ── Tabs + Filters ── */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Tab bar */}
            <div className="border-b border-gray-100 px-5 flex items-center gap-1 pt-1">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => { setActiveTab(t.key); setSearch(""); setStatusFilter("All"); }}
                  className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold rounded-t-lg transition-all -mb-px border-b-2 ${
                    activeTab === t.key
                      ? "border-[#010073] text-[#010073] bg-[#010073]/4"
                      : "border-transparent text-gray-400 hover:text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>

            {/* Toolbar */}
            <div className="px-5 py-3 flex flex-wrap items-center gap-3 border-b border-gray-50 bg-gray-50/40">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search…"
                  className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] bg-white"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-gray-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="pl-3 pr-8 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] bg-white"
                >
                  <option value="All">All Status</option>
                  {statusOptions[activeTab].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              {(search || statusFilter !== "All") && (
                <button
                  onClick={() => { setSearch(""); setStatusFilter("All"); }}
                  className="flex items-center gap-1 px-3 py-2 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <X className="w-3.5 h-3.5" /> Clear
                </button>
              )}
              <span className="ml-auto text-[11px] text-gray-400 font-medium">
                {activeTab === "projects" && `${filteredProjects.length} projects`}
                {activeTab === "drawings" && `${filteredDrawings.length} drawings`}
                {activeTab === "inspections" && `${filteredInspections.length} records`}
                {activeTab === "materials" && `${filteredMaterials.length} items`}
              </span>
            </div>

            {/* ── PROJECTS TABLE ── */}
            {activeTab === "projects" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["Project ID", "Project Name", "Type", "Location", "Progress", "Status", "Priority", "Engineer", "Dates", "Budget"].map((col) => (
                        <th key={col} className="px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredProjects.length === 0 ? (
                      <tr><td colSpan={10} className="px-4 py-16 text-center text-sm text-gray-400">No projects match your filters</td></tr>
                    ) : filteredProjects.map((p, i) => (
                      <tr key={p.id} className={`transition-colors hover:bg-blue-50/30 ${i % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                        <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-[#010073] bg-blue-50 px-2 py-1 rounded border border-blue-200">{p.id}</span></td>
                        <td className="px-4 py-3.5 max-w-[220px]"><div className="font-semibold text-gray-900 text-xs leading-snug">{p.projectName}</div></td>
                        <td className="px-4 py-3.5"><span className="text-[11px] bg-[#010073]/8 text-[#010073] font-bold px-2 py-0.5 rounded">{p.type}</span></td>
                        <td className="px-4 py-3.5 text-xs text-gray-600">{p.location}</td>
                        <td className="px-4 py-3.5 min-w-[110px]">
                          <div className="flex items-center gap-2">
                            <ProgressBar value={p.progress} />
                            <span className="text-[11px] font-bold text-gray-600 shrink-0">{p.progress}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">{statusBadge(p.status)}</td>
                        <td className="px-4 py-3.5"><span className="flex items-center text-xs font-semibold text-gray-700">{priorityDot(p.priority)}{p.priority}</span></td>
                        <td className="px-4 py-3.5 text-xs text-gray-700">{p.engineer}</td>
                        <td className="px-4 py-3.5 text-[11px] text-gray-500 whitespace-nowrap">
                          <div>{p.startDate}</div>
                          <div className="text-gray-400">→ {p.endDate}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-gray-800">{p.budget}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── DRAWINGS TABLE ── */}
            {activeTab === "drawings" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["Drawing No.", "Title", "Type", "Rev", "Status", "Uploaded By", "Date", "Action"].map((col) => (
                        <th key={col} className="px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredDrawings.length === 0 ? (
                      <tr><td colSpan={8} className="px-4 py-16 text-center text-sm text-gray-400">No drawings match your filters</td></tr>
                    ) : filteredDrawings.map((d, i) => (
                      <tr key={d.id} className={`transition-colors hover:bg-blue-50/30 ${i % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                        <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-[#010073] bg-blue-50 px-2 py-1 rounded border border-blue-200">{d.drawingNo}</span></td>
                        <td className="px-4 py-3.5 max-w-[240px]"><div className="text-xs font-semibold text-gray-900">{d.title}</div></td>
                        <td className="px-4 py-3.5"><span className="text-[11px] bg-[#010073]/8 text-[#010073] font-bold px-2 py-0.5 rounded">{d.type}</span></td>
                        <td className="px-4 py-3.5"><span className="font-mono text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{d.revision}</span></td>
                        <td className="px-4 py-3.5">{statusBadge(d.status)}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-700">{d.uploadedBy}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-500">{d.date}</td>
                        <td className="px-4 py-3.5">
                          <button className="flex items-center gap-1 text-[11px] font-semibold text-[#010073] hover:text-blue-800 transition-colors">
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── INSPECTIONS TABLE ── */}
            {activeTab === "inspections" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["ID", "Project", "Inspection Type", "Result", "Inspector", "Date", "Notes"].map((col) => (
                        <th key={col} className="px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredInspections.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-16 text-center text-sm text-gray-400">No inspection records match your filters</td></tr>
                    ) : filteredInspections.map((ins, i) => (
                      <tr key={ins.id} className={`transition-colors hover:bg-blue-50/30 ${i % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                        <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-gray-600 bg-gray-100 px-2 py-1 rounded">{ins.id}</span></td>
                        <td className="px-4 py-3.5 max-w-[200px]"><div className="text-xs font-semibold text-gray-900 leading-snug">{ins.projectName}</div></td>
                        <td className="px-4 py-3.5 text-xs text-gray-700">{ins.inspectionType}</td>
                        <td className="px-4 py-3.5">{statusBadge(ins.result)}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-700">{ins.inspector}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-500">{ins.date}</td>
                        <td className="px-4 py-3.5 max-w-[300px]"><div className="text-[11px] text-gray-500 leading-snug">{ins.notes}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── MATERIALS TABLE ── */}
            {activeTab === "materials" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["ID", "Material", "Grade", "Quantity", "Unit", "Supplier", "Delivery Date", "Status"].map((col) => (
                        <th key={col} className="px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredMaterials.length === 0 ? (
                      <tr><td colSpan={8} className="px-4 py-16 text-center text-sm text-gray-400">No materials match your filters</td></tr>
                    ) : filteredMaterials.map((m, i) => (
                      <tr key={m.id} className={`transition-colors hover:bg-blue-50/30 ${i % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                        <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-gray-600 bg-gray-100 px-2 py-1 rounded">{m.id}</span></td>
                        <td className="px-4 py-3.5"><div className="text-xs font-semibold text-gray-900">{m.materialName}</div></td>
                        <td className="px-4 py-3.5"><span className="font-mono text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{m.grade}</span></td>
                        <td className="px-4 py-3.5 text-xs font-bold text-gray-800">{m.quantity}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-500">{m.unit}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-700">{m.supplier}</td>
                        <td className="px-4 py-3.5 text-xs text-gray-500">{m.deliveryDate}</td>
                        <td className="px-4 py-3.5">{statusBadge(m.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Footer row */}
            <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/60 flex items-center justify-between">
              <p className="text-[11px] text-gray-400">Structural Engineering — Project Control Centre</p>
              <p className="text-[11px] text-gray-400 font-mono">dept-structural · STRUCT</p>
            </div>
          </div>

          {/* ── Bottom Row: Site Activity + Team ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Site Activity Feed */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#010073]" />
                  <h3 className="text-sm font-bold text-gray-800">Site Activity Feed</h3>
                </div>
                <span className="text-[10px] font-bold bg-[#010073] text-white px-2.5 py-1 rounded-full">Live</span>
              </div>
              <div className="divide-y divide-gray-50">
                {[
                  { time: "Today, 10:42 AM", text: "Concrete pour completed at Global-ERP Tower Block-A — Grid A3–A7", type: "success" },
                  { time: "Today, 09:15 AM", text: "Weld rectification work initiated — Warehouse Column C4", type: "warning" },
                  { time: "Today, 08:30 AM", text: "RFI raised for rebar cover non-conformance — Residential Floor 3", type: "error" },
                  { time: "Yesterday, 05:00 PM", text: "Drawing STR-BRG-003-R2 approved by Senior Engineer", type: "success" },
                  { time: "Yesterday, 02:15 PM", text: "Material delivery: 450 cum M40 RMC received at Mumbai site", type: "info" },
                  { time: "Yesterday, 11:00 AM", text: "Pre-stress check passed — Flyover Deck Span 3 & 4", type: "success" },
                ].map((item, idx) => {
                  const dot = { success: "bg-emerald-500", warning: "bg-amber-400", error: "bg-red-500", info: "bg-blue-500" }[item.type];
                  return (
                    <div key={idx} className="px-5 py-3.5 flex items-start gap-3 hover:bg-gray-50/50 transition-colors">
                      <div className="mt-1.5 shrink-0">
                        <span className={`w-2 h-2 rounded-full ${dot} block`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-700 leading-snug">{item.text}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">{item.time}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Team Contacts */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#010073]" />
                <h3 className="text-sm font-bold text-gray-800">Structural Team</h3>
              </div>
              <div className="divide-y divide-gray-50">
                {[
                  { name: "Arjun Mehta", role: "Lead Structural Engineer", initial: "AM", color: "bg-[#010073]" },
                  { name: "Priya Sharma", role: "Steel Structures", initial: "PS", color: "bg-emerald-600" },
                  { name: "Suresh Nair", role: "Bridge & Civil", initial: "SN", color: "bg-purple-600" },
                  { name: "Kavita Rao", role: "RCC Design", initial: "KR", color: "bg-amber-600" },
                  { name: "Deepak Singh", role: "Geotechnical", initial: "DS", color: "bg-blue-600" },
                  { name: "Rahul Verma", role: "Project Coordinator", initial: "RV", color: "bg-rose-600" },
                ].map((member, idx) => (
                  <div key={idx} className="px-5 py-3 flex items-center gap-3 hover:bg-gray-50/50 transition-colors">
                    <div className={`w-8 h-8 rounded-full ${member.color} flex items-center justify-center text-white text-xs font-bold shrink-0`}>
                      {member.initial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-gray-900 truncate">{member.name}</p>
                      <p className="text-[11px] text-gray-400 truncate">{member.role}</p>
                    </div>
                    <span className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title="Online" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
