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
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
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
  { id: "SP003", projectName: "Flyover Deck Widening - NH48", location: "Bengaluru", type: "Bridge", status: "Review", progress: 91, startDate: "2025-06-01", endDate: "2026-07-15", engineer: "Suresh Nair", budget: "₹7.1 Cr", priority: "High" },
  { id: "SP004", projectName: "Residential Complex RCC Frame", location: "Hyderabad", type: "RCC Frame", status: "Active", progress: 33, startDate: "2026-03-01", endDate: "2027-02-28", engineer: "Kavita Rao", budget: "₹3.5 Cr", priority: "Medium" },
  { id: "SP005", projectName: "Retaining Wall & Slope Stability", location: "Chennai", type: "Geotechnical", status: "Completed", progress: 100, startDate: "2025-04-01", endDate: "2026-01-31", engineer: "Deepak Singh", budget: "₹1.2 Cr", priority: "Low" },
  { id: "SP006", projectName: "Metro Station Roof Truss", location: "Delhi", type: "Roof Truss", status: "On Hold", progress: 20, startDate: "2026-05-01", endDate: "2027-01-31", engineer: "Rahul Verma", budget: "₹5.6 Cr", priority: "Medium" },
];

const demoDrawings: DrawingRecord[] = [
  { id: "DWG001", drawingNo: "STR-FDN-001-R3", title: "Foundation Plan - Block A", revision: "R3", type: "Foundation", status: "Approved", uploadedBy: "Arjun Mehta", date: "2026-05-12" },
  { id: "DWG002", drawingNo: "STR-FRM-002-R1", title: "Steel Frame Elevation - Warehouse", revision: "R1", type: "Frame", status: "Under Review", uploadedBy: "Priya Sharma", date: "2026-06-01" },
  { id: "DWG003", drawingNo: "STR-BRG-003-R2", title: "Flyover Deck Section Details", revision: "R2", type: "Bridge", status: "Approved", uploadedBy: "Suresh Nair", date: "2026-04-22" },
  { id: "DWG004", drawingNo: "STR-RCC-004-R0", title: "RCC Beam Layout - Floor 3", revision: "R0", type: "RCC", status: "Draft", uploadedBy: "Kavita Rao", date: "2026-06-17" },
  { id: "DWG005", drawingNo: "STR-RET-005-R4", title: "Retaining Wall Section A-A", revision: "R4", type: "Retaining", status: "Approved", uploadedBy: "Deepak Singh", date: "2026-01-10" },
  { id: "DWG006", drawingNo: "STR-TRS-006-R0", title: "Metro Roof Truss Isometric", revision: "R0", type: "Truss", status: "Draft", uploadedBy: "Rahul Verma", date: "2026-06-18" },
];

const demoInspections: InspectionLog[] = [
  { id: "INS001", projectName: "Global-ERP Tower Block-A Foundation", inspectionType: "Concrete Pour", result: "Pass", inspector: "QC Team Alpha", date: "2026-06-10", notes: "M40 concrete, cube strength 48 MPa - satisfactory." },
  { id: "INS002", projectName: "Industrial Warehouse Steel Frame", inspectionType: "Weld Quality", result: "Conditional", inspector: "QC Team Beta", date: "2026-06-14", notes: "Minor undercut on column flange - rectification required within 7 days." },
  { id: "INS003", projectName: "Flyover Deck Widening", inspectionType: "Pre-stress Check", result: "Pass", inspector: "Third Party Agency", date: "2026-06-08", notes: "All tendons tensioned to 80% UTS - compliant." },
  { id: "INS004", projectName: "Residential Complex RCC Frame", inspectionType: "Reinforcement Check", result: "Fail", inspector: "QC Team Alpha", date: "2026-06-16", notes: "Cover to main bars non-conforming - rework ordered." },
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
type BadgeVariant = "success" | "warning" | "critical" | "secondary" | "default";
function statusBadge(status: string) {
  const map: Record<string, BadgeVariant> = {
    Active: "success",
    Completed: "default",
    "On Hold": "warning",
    Review: "secondary",
    Approved: "success",
    "Under Review": "warning",
    Superseded: "secondary",
    Draft: "secondary",
    Pass: "success",
    Fail: "critical",
    Conditional: "warning",
    Delivered: "success",
    "In Transit": "default",
    Ordered: "secondary",
    Pending: "warning",
  };
  return <Badge variant={map[status] ?? "secondary"}>{status}</Badge>;
}

function priorityDot(priority: string) {
  const c = { High: "bg-crit", Medium: "bg-warn", Low: "bg-good" }[priority] ?? "bg-muted-foreground";
  return <span className={`inline-block w-2 h-2 rounded-pill ${c} mr-1.5`} />;
}

function ProgressBar({ value }: { value: number }) {
  const color = value === 100 ? "bg-good" : value >= 60 ? "bg-primary" : value >= 30 ? "bg-warn" : "bg-crit";
  return (
    <div className="w-full bg-muted rounded-pill h-1.5 overflow-hidden">
      <div className={`h-1.5 rounded-pill transition-all ${color}`} style={{ width: `${value}%` }} />
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string | number; sub: string; color: string }) {
  return (
    <Card>
      <CardContent className="p-5 flex items-start gap-4">
        <div className={`w-10 h-10 rounded-field flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
        <div>
          <p className="text-overline text-muted-foreground/70 mb-0.5">{label}</p>
          <p className="text-metric text-foreground">{value}</p>
          <p className="text-caption text-muted-foreground/70 mt-0.5">{sub}</p>
        </div>
      </CardContent>
    </Card>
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
    <div className="selection:bg-primary selection:text-primary-foreground">
      <main className="px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-[1600px] mx-auto space-y-6">
          <div>
            <h1 className="text-page-title text-foreground">Structural Dashboard</h1>
            <p className="text-caption text-muted-foreground mt-0.5">Structural Engineering · Project Control Centre</p>
          </div>

          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={<Building2 className="w-5 h-5 text-primary" />}
              label="Active Projects"
              value={activeProjects}
              sub="Across all site locations"
              color="bg-primary/10"
            />
            <StatCard
              icon={<CheckCircle2 className="w-5 h-5 text-good" />}
              label="Approved Drawings"
              value={approvedDrawings}
              sub={`of ${demoDrawings.length} total drawings`}
              color="bg-good-soft"
            />
            <StatCard
              icon={<AlertTriangle className="w-5 h-5 text-warn" />}
              label="Pending Actions"
              value={pendingInspections}
              sub="Inspection follow-ups required"
              color="bg-warn-soft"
            />
            <StatCard
              icon={<Activity className="w-5 h-5 text-primary" />}
              label="Materials in Pipeline"
              value={inTransitMaterials}
              sub="Orders & transit combined"
              color="bg-primary/10"
            />
          </div>

          {/* Tab Navigation */}
          <div className="bg-card border border-border rounded-card shadow-flat p-1.5 flex items-center gap-1">
            {[
              { key: 'overview', label: 'Overview', icon: <Building2 className="w-4 h-4" /> },
              { key: 'deliverables', label: 'Deliverables & Deadlines', icon: <FileText className="w-4 h-4" /> },
              { key: 'scrum', label: 'Weekly Scrum', icon: <Kanban className="w-4 h-4" /> },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveMainTab(tab.key as any)}
                className={`flex items-center gap-2 px-4 py-2.5 text-label rounded-field transition-base cursor-pointer ${
                  activeMainTab === tab.key
                    ? 'bg-primary text-primary-foreground shadow-raised'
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
                    <CardTitle className="text-section text-foreground">Deliverables Progress</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={{ value: { label: "Count", color: "var(--chart-1)" } }} className="w-full h-[300px]">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={[{ name: 'Completed', value: 45 }, { name: 'Pending', value: 30 }, { name: 'Under Review', value: 15 }]}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis fontSize={12} tickLine={false} axisLine={false} />
                          <ChartTooltip content={<ChartTooltipContent />} />
                          <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-section text-foreground">Weekly Task Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={{ 
                      TODO: { label: "TO DO", color: "var(--chart-4)" },
                      DOING: { label: "DOING", color: "var(--chart-2)" },
                      DONE: { label: "DONE", color: "var(--chart-3)" } 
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
                    <CardTitle className="text-section text-foreground">Monthly Drawing Output Trend</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ChartContainer config={{ output: { label: "Output", color: "var(--chart-1)" } }} className="w-full h-[300px]">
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

            <div className="bg-card border border-border rounded-card shadow-flat overflow-hidden">
              {/* Toolbar */}
              <div className="px-5 py-4 flex flex-wrap items-center gap-3 border-b border-border bg-muted/10">
                <h3 className="text-overline text-muted-foreground flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" /> Structural Projects
                </h3>
                <div className="relative flex-1 min-w-[220px] ml-4">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 z-10" />
                  <Input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search projects..."
                    className="pl-9"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-muted-foreground/70" />
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">All Status</SelectItem>
                      {["Active", "On Hold", "Completed", "Review"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {(search || statusFilter !== "All") && (
                  <Button variant="outline" size="sm" onClick={() => { setSearch(""); setStatusFilter("All"); }}>
                    <X className="w-3.5 h-3.5" /> Clear
                  </Button>
                )}
                <span className="ml-auto text-caption text-muted-foreground/70 font-medium">
                  {filteredProjects.length} projects
                </span>
              </div>

              {/* ── PROJECTS TABLE ── */}
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-primary hover:bg-primary">
                      {["Project ID", "Project Name", "Type", "Location", "Progress", "Priority", "Lead Engineer", "Dates", "Budget"].map((col) => (
                        <TableHead key={col} className="text-overline text-primary-foreground/70 whitespace-nowrap">{col}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProjects.length === 0 ? (
                      <TableRow><TableCell colSpan={9} className="px-4 py-16 text-center text-body text-muted-foreground/70">No projects match your filters</TableCell></TableRow>
                    ) : filteredProjects.map((p) => (
                      <TableRow
                        key={p.id}
                        onClick={() => handleProjectClick(p)}
                        className="cursor-pointer"
                      >
                        <TableCell><span className="font-mono text-caption font-bold text-primary bg-primary/10 px-2 py-1 rounded-field border border-primary/20">{p.id}</span></TableCell>
                        <TableCell className="max-w-[220px]"><div className="font-semibold text-foreground text-caption leading-snug">{p.projectName}</div></TableCell>
                        <TableCell><span className="text-caption bg-primary/10 text-primary font-bold px-2 py-0.5 rounded-field">{p.type}</span></TableCell>
                        <TableCell className="text-caption text-muted-foreground">{p.location}</TableCell>
                        <TableCell className="min-w-[110px]">
                          <div className="flex items-center gap-2">
                            <ProgressBar value={p.progress} />
                            <span className="text-caption font-bold text-muted-foreground shrink-0">{p.progress}%</span>
                          </div>
                        </TableCell>
                        <TableCell><span className="flex items-center text-caption font-semibold text-foreground">{priorityDot(p.priority)}{p.priority}</span></TableCell>
                        <TableCell className="text-caption text-foreground">{p.engineer}</TableCell>
                        <TableCell className="text-caption text-muted-foreground whitespace-nowrap">
                          <div>{p.startDate}</div>
                          <div className="text-muted-foreground/70">→ {p.endDate}</div>
                        </TableCell>
                        <TableCell className="text-caption font-semibold text-foreground">{p.budget}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Footer row */}
              <div className="px-5 py-3 border-t border-border bg-muted/60 flex items-center justify-between">
                <p className="text-caption text-muted-foreground/70">Structural Engineering - Project Control Centre</p>
                <p className="text-caption text-muted-foreground/70 font-mono">dept-structural · STRUCT</p>
              </div>
            </div>
            </>
          )}



      {/* ── PROJECT MONITORING & DETAILS MODAL ── */}
      <Dialog open={!!selectedProjectDetails} onOpenChange={(o) => { if (!o) setSelectedProjectDetails(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedProjectDetails && (
            <>
              <DialogHeader>
                <DialogTitle className="text-section">
                  Project Details: {selectedProjectDetails.projectName} ({selectedProjectDetails.id})
                </DialogTitle>
                <p className="text-caption text-muted-foreground mt-0.5">
                  Monitor deliverables and manage department assignment
                </p>
              </DialogHeader>

              <div className="space-y-6">
                {/* Project Stats */}
                <div className="grid grid-cols-3 gap-4 bg-muted p-4 rounded-card border border-border">
                  <div>
                    <span className="text-overline text-muted-foreground/70">Project Type</span>
                    <p className="text-body font-semibold text-foreground">{selectedProjectDetails.type}</p>
                  </div>
                  <div>
                    <span className="text-overline text-muted-foreground/70">Location</span>
                    <p className="text-body font-semibold text-foreground">{selectedProjectDetails.location}</p>
                  </div>
                  <div>
                    <span className="text-overline text-muted-foreground/70">Priority</span>
                    <p className="text-body font-semibold text-foreground">{selectedProjectDetails.priority}</p>
                  </div>
                </div>

                {/* Lead Assignment */}
                <div className="space-y-2">
                  <Label className="text-label">Assign Lead Structural Engineer:</Label>
                  <div className="flex gap-2">
                    <Select value={tempLeadName} onValueChange={setTempLeadName}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select Lead Engineer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Arjun Mehta">Arjun Mehta</SelectItem>
                        <SelectItem value="Vikram Malhotra">Vikram Malhotra</SelectItem>
                        <SelectItem value="Sanjay Kumar">Sanjay Kumar</SelectItem>
                        <SelectItem value="Anil Deshpande">Anil Deshpande</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button onClick={handleSaveLead}>Save Assignment</Button>
                  </div>
                </div>

                {/* Progress Summary */}
                <div className="space-y-2">
                  <span className="text-label text-foreground block">Deliverables Completion Progress:</span>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 bg-secondary rounded-pill h-3">
                      <div className="bg-primary h-3 rounded-pill transition-all" style={{ width: `${selectedProjectDetails.progress}%` }} />
                    </div>
                    <span className="text-body font-black text-primary">{selectedProjectDetails.progress}%</span>
                  </div>
                  <p className="text-caption text-muted-foreground">
                    Calculated dynamically from approved/issued structural deliverables.
                  </p>
                </div>

                {/* Deliverables Monitor */}
                <div className="space-y-3">
                  <span className="text-label text-foreground block">Structural Deliverables Checklist:</span>
                  <div className="border border-border rounded-card overflow-hidden">
                    <Table className="text-caption">
                      <TableHeader>
                        <TableRow className="bg-muted">
                          <TableHead className="text-overline">Drawing No</TableHead>
                          <TableHead className="text-overline">Description</TableHead>
                          <TableHead className="text-overline">Status</TableHead>
                          <TableHead className="text-overline">Deadline</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {structDeliverables.filter(d => d.projectId === selectedProjectDetails.id).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-6 text-center text-muted-foreground/70 italic">No drawing deliverables registered yet</TableCell>
                          </TableRow>
                        ) : (
                          structDeliverables.filter(d => d.projectId === selectedProjectDetails.id).map(d => (
                            <TableRow key={d.id}>
                              <TableCell className="font-mono font-bold text-primary">{d.drawingNo}</TableCell>
                              <TableCell className="text-muted-foreground">{d.description}</TableCell>
                              <TableCell>
                                <Badge variant={
                                  d.status === "Approved" ? "success" :
                                  d.status === "Issued" ? "secondary" :
                                  d.status === "In Progress" ? "default" :
                                  "warning"
                                }>
                                  {d.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="font-mono text-muted-foreground">{d.deadline || "-"}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Weekly Status & Planning updates */}
                <div className="space-y-4 border-t border-border pt-4">
                  <span className="text-overline text-foreground flex items-center justify-between">
                    <span>Weekly Status & Planning Update</span>
                    <span className="bg-secondary/10 text-secondary text-caption px-2.5 py-0.5 rounded-pill font-bold font-mono">
                      {getMonThuWeekRange()}
                    </span>
                  </span>

                  <div className="space-y-3 bg-muted/50 p-4 rounded-card border border-border">
                    <div>
                      <Label className="text-overline text-foreground mb-1 block">
                        1. Current Status (Structural Department)
                      </Label>
                      <Textarea
                        value={weeklyStatus}
                        onChange={(e) => setWeeklyStatus(e.target.value)}
                        placeholder="Describe current achievements, layout approvals, GFC releases, etc."
                        className="h-20 resize-none"
                      />
                    </div>
                    <div>
                      <Label className="text-overline text-foreground mb-1 block">
                        2. Upcoming Week Plan (Structural Department)
                      </Label>
                      <Textarea
                        value={weeklyPlan}
                        onChange={(e) => setWeeklyPlan(e.target.value)}
                        placeholder="Specify targets for next week, drawing submission plans, model updates, etc."
                        className="h-20 resize-none"
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button size="sm" onClick={handleSaveWeeklyUpdate}>Save Weekly Update</Button>
                    </div>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="secondary" onClick={() => setSelectedProjectDetails(null)}>
                  Close Monitor
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
          {activeMainTab === 'deliverables' && (
            <DepartmentDeliverablesSchedule department="Structural" themeColor="blue" />
          )}

          {activeMainTab === 'scrum' && (
            <DepartmentScrumBoard department="Structural" themeColor="blue" />
          )}

          {/* ── Bottom Row: Site Activity + Team ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Site Activity Feed */}
            <div className="lg:col-span-2 bg-card border border-border rounded-card shadow-flat overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" />
                  <h3 className="text-section text-foreground">Site Activity Feed</h3>
                </div>
                <span className="text-caption font-bold bg-primary text-primary-foreground px-2.5 py-1 rounded-pill">Live</span>
              </div>
              <div className="divide-y divide-border">
                {[
                  { time: "Today, 10:42 AM", text: "Concrete pour completed at Global-ERP Tower Block-A - Grid A3-A7", type: "success" },
                  { time: "Today, 09:15 AM", text: "Weld rectification work initiated - Warehouse Column C4", type: "warning" },
                  { time: "Today, 08:30 AM", text: "RFI raised for rebar cover non-conformance - Residential Floor 3", type: "error" },
                  { time: "Yesterday, 05:00 PM", text: "Drawing STR-BRG-003-R2 approved by Senior Engineer", type: "success" },
                  { time: "Yesterday, 02:15 PM", text: "Material delivery: 450 cum M40 RMC received at Mumbai site", type: "info" },
                  { time: "Yesterday, 11:00 AM", text: "Pre-stress check passed - Flyover Deck Span 3 & 4", type: "success" },
                ].map((item, idx) => {
                  const dot = { success: "bg-good", warning: "bg-warn", error: "bg-crit", info: "bg-primary" }[item.type];
                  return (
                    <div key={idx} className="px-5 py-3.5 flex items-start gap-3 hover:bg-muted/50 transition-colors">
                      <div className="mt-1.5 shrink-0">
                        <span className={`w-2 h-2 rounded-pill ${dot} block`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-caption text-foreground leading-snug">{item.text}</p>
                        <p className="text-caption text-muted-foreground/70 mt-0.5">{item.time}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Team Contacts */}
            <div className="bg-card border border-border rounded-card shadow-flat overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <h3 className="text-section text-foreground">Structural Team</h3>
              </div>
              <div className="divide-y divide-border">
                {[
                  { name: "Arjun Mehta", role: "Lead Structural Engineer", initial: "AM", color: "bg-primary" },
                  { name: "Priya Sharma", role: "Steel Structures", initial: "PS", color: "bg-good" },
                  { name: "Suresh Nair", role: "Bridge & Civil", initial: "SN", color: "bg-secondary" },
                  { name: "Kavita Rao", role: "RCC Design", initial: "KR", color: "bg-warn" },
                  { name: "Deepak Singh", role: "Geotechnical", initial: "DS", color: "bg-primary" },
                  { name: "Rahul Verma", role: "Project Coordinator", initial: "RV", color: "bg-crit" },
                ].map((member, idx) => (
                  <div key={idx} className="px-5 py-3 flex items-center gap-3 hover:bg-muted/50 transition-colors">
                    <div className={`w-8 h-8 rounded-pill ${member.color} flex items-center justify-center text-primary-foreground text-xs font-bold shrink-0`}>
                      {member.initial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-caption font-semibold text-foreground truncate">{member.name}</p>
                      <p className="text-caption text-muted-foreground/70 truncate">{member.role}</p>
                    </div>
                    <span className="ml-auto w-1.5 h-1.5 rounded-pill bg-good shrink-0" title="Online" />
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
