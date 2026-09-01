import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";
import { useState, useEffect, useMemo } from "react";
import DepartmentDeliverablesSchedule from "./DepartmentDeliverablesSchedule";
import DepartmentScrumBoard from "./DepartmentScrumBoard";
import {
  Building2,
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
  Eye,
  Filter,
  Kanban,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "./ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, AreaChart, Area, XAxis, YAxis, CartesianGrid, Cell } from "recharts";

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
    Superseded: "bg-muted text-muted-foreground border border-border",
    Draft: "bg-muted text-muted-foreground border border-border",
    Pass: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    Fail: "bg-red-100 text-red-700 border border-red-200",
    Conditional: "bg-amber-100 text-amber-700 border border-amber-200",
    Delivered: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    "In Transit": "bg-blue-100 text-blue-700 border border-blue-200",
    Ordered: "bg-purple-100 text-purple-700 border border-purple-200",
    Pending: "bg-amber-100 text-amber-700 border border-amber-200",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-caption font-bold uppercase tracking-wide ${map[status] ?? "bg-muted text-muted-foreground"}`}>
      {status}
    </span>
  );
}

function priorityDot(priority: string) {
  const c = { High: "bg-red-500", Medium: "bg-amber-400", Low: "bg-emerald-500" }[priority] ?? "bg-muted-foreground";
  return <span className={`inline-block w-2 h-2 rounded-full ${c} mr-1.5`} />;
}

function ProgressBar({ value }: { value: number }) {
  const color = value === 100 ? "bg-emerald-500" : value >= 60 ? "bg-primary" : value >= 30 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
      <div className={`h-1.5 rounded-full transition-all ${color}`} style={{ width: `${value}%` }} />
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className={`bg-card rounded-xl border border-border shadow-sm p-5 flex items-start gap-4`}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
      <div>
        <p className="text-xs font-semibold text-muted-foreground/70 uppercase tracking-wider mb-0.5">{label}</p>
        <p className="text-2xl font-bold text-foreground">{value}</p>
        <p className="text-caption text-muted-foreground/70 mt-0.5">{sub}</p>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
type Tab = "projects" | "drawings" | "inspections" | "materials";


const getMonThuWeekRange = (d = new Date()) => {
  const mon = new Date(d);
  const diffToMon = d.getDay() === 0 ? -6 : 1 - d.getDay();
  mon.setDate(d.getDate() + diffToMon);
  const thu = new Date(mon);
  thu.setDate(mon.getDate() + 3);
  const formatDate = (date: Date) => {
    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  };
  return `Week (${formatDate(mon)} - ${formatDate(thu)}, Mon-Thu)`;
};

export default function StructuralDashboard() {
  const [activeMainTab, setActiveMainTab] = useState<'overview' | 'deliverables' | 'scrum'>('overview');
  const [activeTab, setActiveTab] = useState<Tab>("projects");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [structDeliverables, setStructDeliverables] = useState<any[]>([]);
  const [selectedProjectDetails, setSelectedProjectDetails] = useState<any | null>(null);
  const [tempLeadName, setTempLeadName] = useState("");
  useEffect(() => {
    if (selectedProjectDetails) {
      setWeeklyStatus("");
      setWeeklyPlan("");
      setIsWeeklyLoading(true);
      const week = getMonThuWeekRange();
      fetch(`/api/pmg/weekly-updates?projectId=${selectedProjectDetails.id}&department=Structural&weekIdentifier=${encodeURIComponent(week)}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && data.updates && data.updates.length > 0) {
            setWeeklyStatus(data.updates[0].currentStatus || "");
            setWeeklyPlan(data.updates[0].upcomingPlan || "");
          }
        })
        .catch(err => console.warn("Error loading weekly status:", err))
        .finally(() => setIsWeeklyLoading(false));
    }
  }, [selectedProjectDetails]);

  const handleSaveWeeklyUpdate = async () => {
    if (!selectedProjectDetails) return;
    try {
      const week = getMonThuWeekRange();
      const res = await fetch("/api/pmg/weekly-updates", { method: "POST",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({
          projectId: selectedProjectDetails.id,
          department: "Structural",
          weekIdentifier: week,
          currentStatus: weeklyStatus,
          upcomingPlan: weeklyPlan
        })
      });
      const data = await res.json();
      if (data.success) {
        alert("Weekly Status Update saved successfully!");
      } else {
        alert("Failed to save weekly update: " + data.error);
      }
    } catch (err: any) {
      alert("Error saving weekly update: " + err.message);
    }
  };

  const [weeklyStatus, setWeeklyStatus] = useState("");
  const [weeklyPlan, setWeeklyPlan] = useState("");
  const [isWeeklyLoading, setIsWeeklyLoading] = useState(false);

  const fetchStructDeliverables = async () => {
    try {
      const res = await fetch("/api/pmg/deliverables?department=Structural", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.deliverables)) {
        setStructDeliverables(data.deliverables);
      }
    } catch (err) {
      console.warn("Error fetching Structural deliverables:", err);
    }
  };

  useEffect(() => {
    fetchStructDeliverables();
  }, []);

  const handleProjectClick = (p: any) => {
    setSelectedProjectDetails(p);
    setTempLeadName(p.engineer);
  };

  const handleSaveLead = async () => {
    if (!selectedProjectDetails) return;
    try {
      const res = await fetch(`/api/pmg/projects/${selectedProjectDetails.id}`, { method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadStructural: tempLeadName })
      });
      const data = await res.json();
      if (data.success) {
        setPmgProjects(prev => prev.map(proj => proj.projectId === selectedProjectDetails.id ? { ...proj, leadStructural: tempLeadName } : proj));
        setSelectedProjectDetails(prev => ({ ...prev, engineer: tempLeadName }));
        alert("Lead Structural Engineer updated successfully!");
      }
    } catch (err) {
      console.error("Error saving lead:", err);
      alert("Error saving lead structural engineer.");
    }
  };

  // PMG Projects Dynamic State
  const [pmgProjects, setPmgProjects] = useState<any[]>([]);

  // Fetch Projects from Backend API
  useEffect(() => {
    fetch("/api/pmg/projects", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.projects) && data.projects.length > 0) {
          setPmgProjects(data.projects);
        }
      })
      .catch((err) => console.warn("Error fetching projects in structural HOD dashboard:", err));
  }, []);

  const realProjects = useMemo(() => {
    return pmgProjects.map((p) => {
      const nameLower = p.projectName.toLowerCase();
      const isVilla = nameLower.includes("villa");
      const isChakan = nameLower.includes("chakan");
      const isNagpur = nameLower.includes("nagpur");
      const isGuyana = nameLower.includes("guyana");
      const isCEAT = nameLower.includes("ceat");

      return {
        id: p.projectId,
        projectName: p.projectName,
        type: isVilla ? "Residential" : "Commercial",
        location: isChakan ? "Chakan" : isNagpur ? "Nagpur" : isGuyana ? "Guyana" : "Mumbai",
        progress: p.totalDrawings > 0 ? Math.min(100, Math.ceil((p.structural / p.totalDrawings) * 100)) : 70,
        status: isCEAT ? "Active" : "Review" as any,
        priority: isCEAT || isChakan ? "High" as any : "Medium" as any,
        engineer: isCEAT ? "Arjun Mehta" : "Vikram Malhotra",
        startDate: "2026-03-01",
        endDate: "2026-12-31",
        budget: isCEAT ? "₹45 Cr" : "₹18 Cr"
      };
    });
  }, [pmgProjects]);

  // Derived counts
  const activeProjects = realProjects.filter((p) => p.status === "Active").length;
  const pendingInspections = demoInspections.filter((i) => i.result === "Conditional" || i.result === "Fail").length;
  const approvedDrawings = demoDrawings.filter((d) => d.status === "Approved").length;
  const inTransitMaterials = demoMaterials.filter((m) => m.status === "In Transit" || m.status === "Ordered").length;

  // ── Filtered projects ──
  const filteredProjects = useMemo(() => {
    return realProjects.filter((p) => {
      const q = search.toLowerCase();
      const matchSearch = !q || p.projectName.toLowerCase().includes(q) || p.location.toLowerCase().includes(q) || p.engineer.toLowerCase().includes(q);
      const matchStatus = statusFilter === "All" || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [realProjects, search, statusFilter]);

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
    <div className="bg-muted font-sans selection:bg-primary selection:text-primary-foreground">
      <main className="p-6 lg:p-8">
        <div className="max-w-[1600px] mx-auto space-y-6">
          <div>
            <h1 className="text-lg font-bold text-foreground tracking-wide">Structural Dashboard</h1>
            <p className="text-xs text-muted-foreground mt-0.5">Structural Engineering · Project Control Centre</p>
          </div>

          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={<Building2 className="w-5 h-5 text-primary" />}
              label="Active Projects"
              value={activeProjects}
              sub="Across all site locations"
              color="bg-primary/8"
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

          {/* Tab Navigation */}
          <div className="bg-card rounded-xl border border-border shadow-sm p-1.5 flex items-center gap-1">
            {[
              { key: 'overview', label: 'Overview', icon: <Building2 className="w-4 h-4" /> },
              { key: 'deliverables', label: 'Deliverables & Deadlines', icon: <FileText className="w-4 h-4" /> },
              { key: 'scrum', label: 'Weekly Scrum', icon: <Kanban className="w-4 h-4" /> },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveMainTab(tab.key as any)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeMainTab === tab.key
                    ? 'bg-primary text-primary-foreground shadow-md'
                    : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* ── Toolbar & Projects Table ── */}
          {activeMainTab === 'overview' && (
            <>
              {/* ── ANALYTICS SECTION ── */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-bold text-foreground">Deliverables Progress</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={{ value: { label: "Count", color: "hsl(210, 100%, 40%)" } }} className="w-full h-[300px]">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={[{ name: 'Completed', value: 45 }, { name: 'Pending', value: 30 }, { name: 'Under Review', value: 15 }]}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis fontSize={12} tickLine={false} axisLine={false} />
                          <ChartTooltip content={<ChartTooltipContent />} />
                          <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-bold text-foreground">Weekly Task Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={{ 
                      TODO: { label: "TO DO", color: "hsl(0, 0%, 70%)" }, 
                      DOING: { label: "DOING", color: "hsl(45, 100%, 50%)" }, 
                      DONE: { label: "DONE", color: "hsl(140, 100%, 40%)" } 
                    }} className="w-full h-[300px]">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={[
                            { name: 'TO DO', value: 20, fill: "var(--color-TODO)" },
                            { name: 'DOING', value: 35, fill: "var(--color-DOING)" },
                            { name: 'DONE', value: 45, fill: "var(--color-DONE)" }
                          ]} dataKey="value" nameKey="name" innerRadius={60} strokeWidth={2}>
                            <Cell key="cell-0" />
                            <Cell key="cell-1" />
                            <Cell key="cell-2" />
                          </Pie>
                          <ChartTooltip content={<ChartTooltipContent />} />
                          <ChartLegend content={<ChartLegendContent />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-sm font-bold text-foreground">Monthly Drawing Output Trend</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={{ output: { label: "Output", color: "hsl(220, 80%, 50%)" } }} className="w-full h-[300px]">
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={[
                          { month: 'Jan', output: 10 }, { month: 'Feb', output: 25 },
                          { month: 'Mar', output: 15 }, { month: 'Apr', output: 30 },
                          { month: 'May', output: 28 }, { month: 'Jun', output: 40 }
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis fontSize={12} tickLine={false} axisLine={false} />
                          <ChartTooltip content={<ChartTooltipContent />} />
                          <Area type="monotone" dataKey="output" stroke="var(--color-output)" fill="var(--color-output)" fillOpacity={0.2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  </CardContent>
                </Card>
              </div>

            <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              {/* Toolbar */}
              <div className="px-5 py-4 flex flex-wrap items-center gap-3 border-b border-border bg-muted/10">
                <h3 className="text-xs font-black text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" /> Structural Projects
                </h3>
                <div className="relative flex-1 min-w-[220px] ml-4">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search projects..."
                    className="w-full pl-9 pr-3 py-2 border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 bg-card"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-muted-foreground/70" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="pl-3 pr-8 py-2 border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 bg-card"
                  >
                    <option value="All">All Status</option>
                    {["Active", "On Hold", "Completed", "Review"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                {(search || statusFilter !== "All") && (
                  <button
                    onClick={() => { setSearch(""); setStatusFilter("All"); }}
                    className="flex items-center gap-1 px-3 py-2 text-xs text-muted-foreground border border-border rounded-lg hover:bg-muted transition-colors"
                  >
                    <X className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
                <span className="ml-auto text-caption text-muted-foreground/70 font-medium">
                  {filteredProjects.length} projects
                </span>
              </div>

              {/* ── PROJECTS TABLE ── */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-primary">
                      {["Project ID", "Project Name", "Type", "Location", "Progress", "Priority", "Lead Engineer", "Dates", "Budget"].map((col) => (
                        <th key={col} className="px-4 py-3 text-caption font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredProjects.length === 0 ? (
                      <tr><td colSpan={9} className="px-4 py-16 text-center text-sm text-muted-foreground/70">No projects match your filters</td></tr>
                    ) : filteredProjects.map((p, i) => (
                      <tr
                        key={p.id}
                        onClick={() => handleProjectClick(p)}
                        className={`transition-colors hover:bg-blue-50/30 cursor-pointer ${i % 2 === 0 ? "bg-card" : "bg-muted/40"}`}
                      >
                        <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-primary bg-blue-50 px-2 py-1 rounded border border-blue-200">{p.id}</span></td>
                        <td className="px-4 py-3.5 max-w-[220px]"><div className="font-semibold text-foreground text-xs leading-snug">{p.projectName}</div></td>
                        <td className="px-4 py-3.5"><span className="text-caption bg-primary/8 text-primary font-bold px-2 py-0.5 rounded">{p.type}</span></td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground">{p.location}</td>
                        <td className="px-4 py-3.5 min-w-[110px]">
                          <div className="flex items-center gap-2">
                            <ProgressBar value={p.progress} />
                            <span className="text-caption font-bold text-muted-foreground shrink-0">{p.progress}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5"><span className="flex items-center text-xs font-semibold text-foreground">{priorityDot(p.priority)}{p.priority}</span></td>
                        <td className="px-4 py-3.5 text-xs text-foreground">{p.engineer}</td>
                        <td className="px-4 py-3.5 text-caption text-muted-foreground whitespace-nowrap">
                          <div>{p.startDate}</div>
                          <div className="text-muted-foreground/70">→ {p.endDate}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-foreground">{p.budget}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Footer row */}
              <div className="px-5 py-3 border-t border-border bg-muted/60 flex items-center justify-between">
                <p className="text-caption text-muted-foreground/70">Structural Engineering — Project Control Centre</p>
                <p className="text-caption text-muted-foreground/70 font-mono">dept-structural · STRUCT</p>
              </div>
            </div>
            </>
          )}



      {/* ── PROJECT MONITORING & DETAILS MODAL ── */}
      {selectedProjectDetails && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            {/* Header */}
            <div className="bg-primary text-primary-foreground p-5 flex items-center justify-between border-b border-card/10">
              <div>
                <h3 className="text-base font-bold tracking-wide">
                  Project Details: {selectedProjectDetails.projectName} ({selectedProjectDetails.id})
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  Monitor deliverables and manage department assignment
                </p>
              </div>
              <button
                onClick={() => setSelectedProjectDetails(null)}
                className="p-1.5 text-primary-foreground/80 hover:text-primary-foreground hover:bg-card/10 rounded-lg transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
              {/* Project Stats */}
              <div className="grid grid-cols-3 gap-4 bg-muted p-4 rounded-xl border border-border">
                <div>
                  <span className="text-caption font-bold text-muted-foreground/70 uppercase">Project Type</span>
                  <p className="text-sm font-semibold text-foreground">{selectedProjectDetails.type}</p>
                </div>
                <div>
                  <span className="text-caption font-bold text-muted-foreground/70 uppercase">Location</span>
                  <p className="text-sm font-semibold text-foreground">{selectedProjectDetails.location}</p>
                </div>
                <div>
                  <span className="text-caption font-bold text-muted-foreground/70 uppercase">Priority</span>
                  <p className="text-sm font-semibold text-foreground">{selectedProjectDetails.priority}</p>
                </div>
              </div>

              {/* Lead Assignment */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground block">Assign Lead Structural Engineer:</label>
                <div className="flex gap-2">
                  <select
                    value={tempLeadName}
                    onChange={(e) => setTempLeadName(e.target.value)}
                    className="flex-1 bg-muted border border-border rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Select Lead Engineer</option>
                    <option value="Arjun Mehta">Arjun Mehta</option>
                    <option value="Vikram Malhotra">Vikram Malhotra</option>
                    <option value="Sanjay Kumar">Sanjay Kumar</option>
                    <option value="Anil Deshpande">Anil Deshpande</option>
                  </select>
                  <button
                    onClick={handleSaveLead}
                    className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl shadow-sm transition-all"
                  >
                    Save Assignment
                  </button>
                </div>
              </div>

              {/* Progress Summary */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-foreground block">Deliverables Completion Progress:</span>
                <div className="flex items-center gap-3">
                  <div className="flex-1 bg-secondary rounded-full h-3">
                    <div className="bg-primary h-3 rounded-full transition-all" style={{ width: `${selectedProjectDetails.progress}%` }} />
                  </div>
                  <span className="text-sm font-black text-primary">{selectedProjectDetails.progress}%</span>
                </div>
                <p className="text-caption text-muted-foreground">
                  Calculated dynamically from approved/issued structural deliverables.
                </p>
              </div>

              {/* Deliverables Monitor */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-foreground block">Structural Deliverables Checklist:</span>
                <div className="border border-border rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-muted text-muted-foreground font-bold border-b border-border">
                      <tr>
                        <th className="py-2 px-3">Drawing No</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Deadline</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {structDeliverables.filter(d => d.projectId === selectedProjectDetails.id).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-muted-foreground/70 italic">No drawing deliverables registered yet</td>
                        </tr>
                      ) : (
                        structDeliverables.filter(d => d.projectId === selectedProjectDetails.id).map(d => (
                          <tr key={d.id} className="hover:bg-muted/50">
                            <td className="py-2 px-3 font-mono font-bold text-primary">{d.drawingNo}</td>
                            <td className="py-2 px-3 text-muted-foreground">{d.description}</td>
                            <td className="py-2 px-3">
                              <span className={`px-2 py-0.5 rounded text-caption font-bold ${
                                d.status === "Approved" ? "bg-emerald-100 text-emerald-800" :
                                d.status === "Issued" ? "bg-purple-100 text-purple-800" :
                                d.status === "In Progress" ? "bg-blue-100 text-blue-800" :
                                "bg-amber-100 text-amber-800"
                              }`}>
                                {d.status}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-mono text-muted-foreground">{d.deadline || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
              {/* Weekly Status & Planning updates */}
              <div className="space-y-4 border-t border-border pt-4">
                <span className="text-xs font-bold text-foreground block uppercase tracking-wider flex items-center justify-between">
                  <span>Weekly Status & Planning Update</span>
                  <span className="bg-purple-100 text-purple-700 text-caption px-2.5 py-0.5 rounded-full font-bold font-mono">
                    {getMonThuWeekRange()}
                  </span>
                </span>
                
                <div className="space-y-3 bg-purple-50/30 p-4 rounded-xl border border-purple-100/50">
                  <div>
                    <label className="block text-caption font-bold text-foreground uppercase mb-1">
                      1. Current Status (Structural Department)
                    </label>
                    <textarea
                      value={weeklyStatus}
                      onChange={(e) => setWeeklyStatus(e.target.value)}
                      placeholder="Describe current achievements, layout approvals, GFC releases, etc."
                      className="w-full px-3 py-2 border border-border rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-900/20 h-20 resize-none bg-card text-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-caption font-bold text-foreground uppercase mb-1">
                      2. Upcoming Week Plan (Structural Department)
                    </label>
                    <textarea
                      value={weeklyPlan}
                      onChange={(e) => setWeeklyPlan(e.target.value)}
                      placeholder="Specify targets for next week, drawing submission plans, model updates, etc."
                      className="w-full px-3 py-2 border border-border rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-900/20 h-20 resize-none bg-card text-foreground"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      onClick={handleSaveWeeklyUpdate}
                      className="px-4 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-caption font-bold rounded-lg shadow-sm transition-all"
                    >
                      Save Weekly Update
                    </button>
                  </div>
                </div>
              </div>

            {/* Footer */}
            <div className="bg-muted p-4 border-t border-border flex justify-end">
              <button
                onClick={() => setSelectedProjectDetails(null)}
                className="px-4 py-2 border border-border hover:bg-muted text-foreground text-xs font-semibold rounded-xl transition-all"
              >
                Close Monitor
              </button>
            </div>
          </div>
        </div>
      )}
          {activeMainTab === 'deliverables' && (
            <DepartmentDeliverablesSchedule department="Structural" themeColor="blue" />
          )}

          {activeMainTab === 'scrum' && (
            <DepartmentScrumBoard department="Structural" themeColor="blue" />
          )}

          {/* ── Bottom Row: Site Activity + Team ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Site Activity Feed */}
            <div className="lg:col-span-2 bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">Site Activity Feed</h3>
                </div>
                <span className="text-caption font-bold bg-primary text-primary-foreground px-2.5 py-1 rounded-full">Live</span>
              </div>
              <div className="divide-y divide-border">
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
                    <div key={idx} className="px-5 py-3.5 flex items-start gap-3 hover:bg-muted/50 transition-colors">
                      <div className="mt-1.5 shrink-0">
                        <span className={`w-2 h-2 rounded-full ${dot} block`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground leading-snug">{item.text}</p>
                        <p className="text-caption text-muted-foreground/70 mt-0.5">{item.time}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Team Contacts */}
            <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Structural Team</h3>
              </div>
              <div className="divide-y divide-border">
                {[
                  { name: "Arjun Mehta", role: "Lead Structural Engineer", initial: "AM", color: "bg-primary" },
                  { name: "Priya Sharma", role: "Steel Structures", initial: "PS", color: "bg-emerald-600" },
                  { name: "Suresh Nair", role: "Bridge & Civil", initial: "SN", color: "bg-purple-600" },
                  { name: "Kavita Rao", role: "RCC Design", initial: "KR", color: "bg-amber-600" },
                  { name: "Deepak Singh", role: "Geotechnical", initial: "DS", color: "bg-blue-600" },
                  { name: "Rahul Verma", role: "Project Coordinator", initial: "RV", color: "bg-rose-600" },
                ].map((member, idx) => (
                  <div key={idx} className="px-5 py-3 flex items-center gap-3 hover:bg-muted/50 transition-colors">
                    <div className={`w-8 h-8 rounded-full ${member.color} flex items-center justify-center text-primary-foreground text-xs font-bold shrink-0`}>
                      {member.initial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{member.name}</p>
                      <p className="text-caption text-muted-foreground/70 truncate">{member.role}</p>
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
