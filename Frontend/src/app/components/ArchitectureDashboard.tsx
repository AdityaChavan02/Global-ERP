import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";
import { useState, useMemo, useEffect } from "react";
import DepartmentDeliverablesSchedule from "./DepartmentDeliverablesSchedule";
import {
  ORG_CODES, AREA_CODES, DISCIPLINE_CODES, DOC_TYPE_CODES, REVISION_CODES,
  DEPARTMENT_TO_DISCIPLINE, deriveOrgCode, composeDocNumber,
} from "../constants/documentNumberStandard";
import DepartmentScrumBoard from "./DepartmentScrumBoard";
import { DesignInspectionsPanel, DesignMaterialsPanel } from './design/DesignQaPanels';
import {
  Compass,
  Search,
  FileText,
  CheckCircle2,
  Clock,
  Layers,
  Download,
  Plus,
  RefreshCw,
  Box,
  Palette,
  CheckSquare,
  Lock,
  Save,
  Edit3,
  ShieldCheck,
  Building,
  Building2,
  Kanban,
  Hash,
  ClipboardList,
  Wrench,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, AreaChart, Area, XAxis, YAxis, CartesianGrid, Cell } from "recharts";

interface ArchProject {
  id: string;
  projectName: string;
  location: string;
  type: string;
  status: "Design Phase" | "Under Review" | "Approved" | "Revision Needed";
  progress: number;
  startDate: string;
  leadArchitect: string;
  budget: string;
}

interface BIMModel {
  id: string;
  modelNo: string;
  title: string;
  lod: "LOD 200" | "LOD 300" | "LOD 400" | "LOD 500";
  status: "Approved" | "Under Review" | "Draft";
  author: string;
  date: string;
}

interface DesignSpec {
  id: string;
  category: "Facade" | "Interior Finish" | "Spatial Layout" | "Landscape";
  title: string;
  status: "Approved" | "Pending" | "Revision Required";
  reviewer: string;
  updatedAt: string;
}

interface PMGProject {
  srNo: number;
  projectId: string;
  projectName: string;
  architecture: number;
  structural: number;
  mechanical: number;
  electrical: number;
  pheFf: number;
  totalDrawings: number;
  leadArchitecture?: string;
  leadStructural?: string;
  leadMechanical?: string;
  leadElectrical?: string;
  leadPheFf?: string;
}

const defaultPmgProjects: PMGProject[] = [
  { srNo: 1, projectId: "1002", projectName: "CEAT Nagpur", architecture: 51, structural: 164, mechanical: 141, electrical: 74, pheFf: 15, totalDrawings: 445 },
  { srNo: 2, projectId: "1007", projectName: "M&M Nagpur", architecture: 27, structural: 39, mechanical: 30, electrical: 75, pheFf: 20, totalDrawings: 191 },
  { srNo: 3, projectId: "1006", projectName: "M&M Chakan", architecture: 16, structural: 28, mechanical: 7, electrical: 35, pheFf: 16, totalDrawings: 102 },
  { srNo: 4, projectId: "1008", projectName: "Prologis KV", architecture: 22, structural: 45, mechanical: 18, electrical: 30, pheFf: 12, totalDrawings: 127 },
];

const demoProjects: ArchProject[] = [
  { id: "AP001", projectName: "Global-ERP Highrise Commercial Tower", location: "Mumbai", type: "Commercial", status: "Approved", progress: 85, startDate: "2025-08-01", leadArchitect: "Ananya Deshmukh", budget: "₹18.5 Cr" },
  { id: "AP002", projectName: "Luxury Residential Villa Complex", location: "Goa", type: "Residential", status: "Design Phase", progress: 45, startDate: "2026-01-10", leadArchitect: "Karan Johar", budget: "₹9.2 Cr" },
  { id: "AP003", projectName: "IT Park Master Plan & Facade", location: "Pune", type: "Mixed-Use", status: "Under Review", progress: 68, startDate: "2025-11-15", leadArchitect: "Rohit Sharma", budget: "₹24.0 Cr" },
  { id: "AP004", projectName: "Metro Transit Hub Architecture", location: "Delhi", type: "Infrastructure", status: "Revision Needed", progress: 30, startDate: "2026-03-01", leadArchitect: "Priya Roy", budget: "₹32.0 Cr" },
];

const demoBimModels: BIMModel[] = [
  { id: "BIM001", modelNo: "ARCH-TOW-LOD400", title: "Tower Structural Facade & Glazing Model", lod: "LOD 400", status: "Approved", author: "Ananya Deshmukh", date: "2026-06-12" },
  { id: "BIM002", modelNo: "ARCH-VIL-LOD300", title: "Villa Interior Spatial Partition Model", lod: "LOD 300", status: "Under Review", author: "Karan Johar", date: "2026-06-20" },
  { id: "BIM003", modelNo: "ARCH-ITP-LOD500", title: "IT Park As-Built Architectural BIM", lod: "LOD 500", status: "Approved", author: "Rohit Sharma", date: "2026-05-30" },
];

const demoSpecs: DesignSpec[] = [
  { id: "SPC001", category: "Facade", title: "Double-Glazed Low-E Curtain Wall Specification", status: "Approved", reviewer: "Ananya Deshmukh", updatedAt: "2026-06-15" },
  { id: "SPC002", category: "Interior Finish", title: "Acoustic Wall Panelling & Marble Flooring", status: "Pending", reviewer: "Karan Johar", updatedAt: "2026-06-18" },
  { id: "SPC003", category: "Landscape", title: "Podium Garden & Green Roof Thermal Insulation", status: "Revision Required", reviewer: "Priya Roy", updatedAt: "2026-06-22" },
];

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

export default function ArchitectureDashboard() {
  const [activeMainTab, setActiveMainTab] = useState<'overview' | 'deliverables' | 'scrum' | 'inspections' | 'materials'>('overview');
  
  const [search, setSearch] = useState("");
  const [lastRefresh] = useState(new Date().toLocaleTimeString());
  const [selectedProjectDetails, setSelectedProjectDetails] = useState<any | null>(null);
  const [tempLeadName, setTempLeadName] = useState("");
  useEffect(() => {
    if (selectedProjectDetails) {
      setWeeklyStatus("");
      setWeeklyPlan("");
      setIsWeeklyLoading(true);
      const week = getMonThuWeekRange();
      fetch(`/api/pmg/weekly-updates?projectId=${selectedProjectDetails.id}&department=Architecture&weekIdentifier=${encodeURIComponent(week)}`)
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
          department: "Architecture",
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

  const handleProjectClick = (p: any) => {
    setSelectedProjectDetails(p);
    setTempLeadName(p.leadArchitect);
  };

  const handleSaveLead = async () => {
    if (!selectedProjectDetails) return;
    try {
      const res = await fetch(`/api/pmg/projects/${selectedProjectDetails.id}`, { method: "PATCH",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({ leadArchitecture: tempLeadName })
      });
      const data = await res.json();
      if (data.success) {
        setPmgProjects(prev => prev.map(p => p.projectId === selectedProjectDetails.id ? { ...p, leadArchitecture: tempLeadName } : p));
        setSelectedProjectDetails(prev => ({ ...prev, leadArchitect: tempLeadName }));
        alert("Lead Architect updated successfully!");
      }
    } catch (err) {
      console.error("Error saving lead:", err);
      alert("Error saving lead architect.");
    }
  };

  // PMG Projects Dynamic State
  const [pmgProjects, setPmgProjects] = useState<PMGProject[]>(() => {
    try {
      const saved = localStorage.getItem("pmg_projects_v3");
      return saved ? JSON.parse(saved) : defaultPmgProjects;
    } catch {
      return defaultPmgProjects;
    }
  });

  // Fetch Projects from Backend API
  useEffect(() => {
    fetch("/api/pmg/projects", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.projects) && data.projects.length > 0) {
          setPmgProjects(data.projects);
        }
      })
      .catch((err) => console.warn("Using local cache for Architecture PMG projects:", err));
  }, []);

    // ── Architecture Deliverables State (Connected to PostgreSQL DB) ──
  const [archDeliverables, setArchDeliverables] = useState<any[]>([]);
  const [isArchModalOpen, setIsArchModalOpen] = useState(false);
  const [selectedProjForDrawing, setSelectedProjForDrawing] = useState("1007");

  const [dwgNo, setDwgNo] = useState("");
  const [dwgDesc, setDwgDesc] = useState("");

  // COMPANY Document Numbering State
  const [archOrgCode, setArchOrgCode] = useState("");
  const [archAreaCode, setArchAreaCode] = useState("00");
  const [archDocTypeCode, setArchDocTypeCode] = useState("DWG");
  const [archRevisionCode, setArchRevisionCode] = useState("R0");

  // Auto-derive ORG code when selected project changes
  useEffect(() => {
    const proj = pmgProjects.find((p) => p.projectId === selectedProjForDrawing);
    if (proj) setArchOrgCode(deriveOrgCode(proj.projectName));
  }, [selectedProjForDrawing, pmgProjects]);

  // Auto-compute next sequential number for Architecture
  const archNextSeqNo = useMemo(() => {
    const existing = archDeliverables.filter((d: any) => d.projectId === selectedProjForDrawing);
    return existing.length + 1;
  }, [archDeliverables, selectedProjForDrawing]);

  // Live-compose document number
  const archComposedDocNo = useMemo(() => {
    return composeDocNumber(selectedProjForDrawing, archOrgCode, archAreaCode, "AR", archNextSeqNo, archDocTypeCode, archRevisionCode);
  }, [selectedProjForDrawing, archOrgCode, archAreaCode, archNextSeqNo, archDocTypeCode, archRevisionCode]);

  const dynamicOrgCodes = useMemo(() => {
    const list = [...ORG_CODES];
    pmgProjects.forEach((p) => {
      const derived = deriveOrgCode(p.projectName);
      if (!list.some((o) => o.code === derived)) {
        list.push({
          code: derived,
          description: p.projectName,
          keywords: []
        });
      }
    });
    return list;
  }, [pmgProjects]);

  const fetchArchDeliverables = async () => {
    try {
      const res = await fetch("/api/pmg/deliverables?department=Architecture", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.deliverables)) {
        setArchDeliverables(data.deliverables);
      }
    } catch (err) {
      console.warn("Using local state for Arch deliverables:", err);
    }
  };

  useEffect(() => {
    fetchArchDeliverables();
  }, []);

  const handleAddArchDrawing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dwgDesc.trim()) return;

    const matchedProj = pmgProjects.find((p) => p.projectId === selectedProjForDrawing);
    const projectName = matchedProj ? matchedProj.projectName : "M&M Nagpur";

    try {
      const res = await fetch("/api/pmg/deliverables", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drawingNo: archComposedDocNo,
          description: dwgDesc.trim(),
          department: "Architecture",
          projectId: selectedProjForDrawing,
          projectName,
          status: "Pending",
        }),
      });
      const data = await res.json();
      if (data.success && data.deliverable) {
        const updatedList = [...archDeliverables, data.deliverable];
        setArchDeliverables(updatedList);

        // Auto-calculate new Architecture count for this project
        const projDrawings = updatedList.filter(d => d.projectId === selectedProjForDrawing);
        const newArchCount = projDrawings.length;

        // Auto-increment editCounts state
        setEditCounts((prev) => ({ ...prev, [selectedProjForDrawing]: newArchCount }));

        // Auto-update pmgProjects state & sync to backend PMG database
        const updatedProjects = pmgProjects.map((p) => {
          if (p.projectId === selectedProjForDrawing) {
            const totalDrawings = newArchCount + p.structural + p.mechanical + p.electrical + p.pheFf;
            return { ...p, architecture: newArchCount, totalDrawings };
          }
          return p;
        });
        setPmgProjects(updatedProjects);
        localStorage.setItem("pmg_projects_v3", JSON.stringify(updatedProjects));

        // Sync to backend DB
        fetch(`/api/pmg/projects/${selectedProjForDrawing}`, { method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ architecture: newArchCount }),
        }).catch((err) => console.warn("Auto-sync project count error:", err));
      }
    } catch (err) {
      console.error("Error creating Arch drawing:", err);
    }

    setDwgNo("");
    setDwgDesc("");
    setIsArchModalOpen(false);
  };

  const [editCounts, setEditCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    // Keep local edit state synced with loaded pmgProjects
    const initialMap: Record<string, number> = {};
    pmgProjects.forEach((p) => {
      initialMap[p.projectId] = p.architecture;
    });
    setEditCounts(initialMap);
  }, [pmgProjects]);

  // Handle saving Architectural deliverables to backend API
  const saveArchDeliverables = async (projectId: string) => {
    const newArchCount = editCounts[projectId] ?? 0;
    try {
      await fetch(`/api/pmg/projects/${projectId}`, { method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ architecture: newArchCount }),
      });
    } catch (e) {
      console.warn("Backend update failed, using local update:", e);
    }

    const updated = pmgProjects.map((p) => {
      if (p.projectId === projectId) {
        const totalDrawings = newArchCount + p.structural + p.mechanical + p.electrical + p.pheFf;
        return { ...p, architecture: newArchCount, totalDrawings };
      }
      return p;
    });
    setPmgProjects(updated);
    localStorage.setItem("pmg_projects_v3", JSON.stringify(updated));
  };


  const realProjects = useMemo(() => {
    return pmgProjects.map((p) => {
      const nameLower = p.projectName.toLowerCase();
      const isVilla = nameLower.includes("villa");
      const isTransit = nameLower.includes("transit") || nameLower.includes("prologis");
      const isCEAT = nameLower.includes("ceat");
      const isNagpur = nameLower.includes("nagpur");
      const isChakan = nameLower.includes("chakan");
      const isGuyana = nameLower.includes("guyana");

      const projDels = archDeliverables.filter((d: any) => d.projectId === p.projectId);
      const completed = projDels.filter((d: any) => d.status === "Approved" || d.status === "Issued").length;
      const progressPercent = projDels.length > 0 ? Math.round((completed / projDels.length) * 100) : 0;

      return {
        id: p.projectId,
        projectName: p.projectName,
        type: isVilla ? "Residential" : isTransit ? "Infrastructure" : "Commercial",
        location: isChakan ? "Chakan" : isNagpur ? "Nagpur" : isGuyana ? "Guyana" : "Mumbai",
        status: (isCEAT || isTransit) ? "Approved" : "Design Phase" as any,
        leadArchitect: p.leadArchitecture || (isCEAT ? "Ananya Deshmukh" : isTransit ? "Priya Roy" : "Rohit Sharma"),
        progress: progressPercent,
        startDate: "2026-03-01",
        budget: isCEAT ? "₹45 Cr" : "₹18 Cr"
      };
    });
  }, [pmgProjects, archDeliverables]);

  const filteredProjects = useMemo(() => {
    return realProjects.filter((p) => {
      const q = search.toLowerCase();
      return !q || p.projectName.toLowerCase().includes(q) || p.location.toLowerCase().includes(q) || p.leadArchitect.toLowerCase().includes(q);
    });
  }, [realProjects, search]);

  return (
    <div className="selection:bg-primary selection:text-primary-foreground">
      <main className="px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-[1600px] mx-auto space-y-6">
          <div>
            <h1 className="text-page-title text-foreground">Architectural Department Dashboard</h1>
            <p className="text-caption text-muted-foreground mt-0.5">Architecture & Design HOD Hub · Deliverables Control</p>
          </div>


          {/* Tab Navigation */}
          <div className="bg-card border border-border rounded-card shadow-flat p-1.5 flex items-center gap-1">
            {[
              { key: 'overview', label: 'Overview', icon: <Building2 className="w-4 h-4" /> },
              { key: 'deliverables', label: 'Deliverables & Deadlines', icon: <FileText className="w-4 h-4" /> },
              { key: 'scrum', label: 'Weekly Scrum', icon: <Kanban className="w-4 h-4" /> },
              { key: 'inspections', label: 'Inspections', icon: <ClipboardList className="w-4 h-4" /> },
              { key: 'materials', label: 'Materials', icon: <Wrench className="w-4 h-4" /> },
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

              {/* Controls Bar */}
              <div className="bg-card border border-border rounded-card shadow-flat p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                <h3 className="text-overline text-muted-foreground flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" /> Architectural Projects
                </h3>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-muted-foreground/70 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
                  <Input
                    type="text"
                    placeholder="Search projects..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {/* Table Container */}
              <div className="bg-card border border-border rounded-card shadow-flat overflow-hidden">
                <div className="overflow-x-auto min-w-0">
                  <Table className="text-caption">
                    <TableHeader>
                      <TableRow className="bg-muted/75">
                        <TableHead className="text-overline">Project Name</TableHead>
                        <TableHead className="text-overline">Type</TableHead>
                        <TableHead className="text-overline">Location</TableHead>
                        <TableHead className="text-overline">Lead Architect</TableHead>
                        <TableHead className="text-overline">Progress</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredProjects.map((p) => (
                        <TableRow
                          key={p.id}
                          onClick={() => handleProjectClick(p)}
                          className="cursor-pointer"
                        >
                          <TableCell className="font-semibold text-foreground">{p.projectName}</TableCell>
                          <TableCell>{p.type}</TableCell>
                          <TableCell>{p.location}</TableCell>
                          <TableCell>{p.leadArchitect}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="w-24 bg-secondary rounded-pill h-2">
                                <div className="bg-primary h-2 rounded-pill" style={{ width: `${p.progress}%` }} />
                              </div>
                              <span className="text-label text-muted-foreground">{p.progress}%</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>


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
                <div className="grid grid-cols-2 gap-4 bg-muted p-4 rounded-card border border-border">
                  <div>
                    <span className="text-overline text-muted-foreground/70">Project Type</span>
                    <p className="text-body font-semibold text-foreground">{selectedProjectDetails.type}</p>
                  </div>
                  <div>
                    <span className="text-overline text-muted-foreground/70">Location</span>
                    <p className="text-body font-semibold text-foreground">{selectedProjectDetails.location}</p>
                  </div>
                </div>

                {/* Lead Assignment */}
                <div className="space-y-2">
                  <Label className="text-label">Assign Lead Architect:</Label>
                  <div className="flex gap-2">
                    <Select value={tempLeadName} onValueChange={setTempLeadName}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select Lead Architect" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Ananya Deshmukh">Ananya Deshmukh</SelectItem>
                        <SelectItem value="Rohit Sharma">Rohit Sharma</SelectItem>
                        <SelectItem value="Priya Roy">Priya Roy</SelectItem>
                        <SelectItem value="Karan Johar">Karan Johar</SelectItem>
                        <SelectItem value="Arjun Mehta">Arjun Mehta</SelectItem>
                        <SelectItem value="Vikram Malhotra">Vikram Malhotra</SelectItem>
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
                    Calculated dynamically from approved/issued drawing deliverables.
                  </p>
                </div>

                {/* Deliverables Monitor */}
                <div className="space-y-3">
                  <span className="text-label text-foreground block">Architecture Deliverables Checklist:</span>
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
                        {archDeliverables.filter(d => d.projectId === selectedProjectDetails.id).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-6 text-center text-muted-foreground/70 italic">No drawing deliverables registered yet</TableCell>
                          </TableRow>
                        ) : (
                          archDeliverables.filter(d => d.projectId === selectedProjectDetails.id).map(d => (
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
                        1. Current Status (Architectural Department)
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
                        2. Upcoming Week Plan (Architectural Department)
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
              </div>
            </>
          )}

          {activeMainTab === 'deliverables' && (
            <DepartmentDeliverablesSchedule department="Architecture" themeColor="purple" />
          )}

          {activeMainTab === 'scrum' && (
            <DepartmentScrumBoard department="Architecture" themeColor="purple" />
          )}

          {activeMainTab === 'inspections' && (
            <DesignInspectionsPanel department="Architecture" projects={pmgProjects.map((p) => ({ projectId: p.projectId, projectName: p.projectName }))} />
          )}

          {activeMainTab === 'materials' && (
            <DesignMaterialsPanel department="Architecture" projects={pmgProjects.map((p) => ({ projectId: p.projectId, projectName: p.projectName }))} />
          )}
        </div>
      </main>

      {/* ── HOD ADD ARCHITECTURE DRAWING MODAL - COMPANY Standard ── */}
      <Dialog open={isArchModalOpen} onOpenChange={setIsArchModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-section flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <span>Add Architecture Drawing Deliverable</span>
            </DialogTitle>
          </DialogHeader>

          {/* Live Document Number Preview */}
          <div className="bg-muted/50 border border-border rounded-card px-6 py-3">
            <div className="flex items-center gap-2 mb-1">
              <Hash className="w-4 h-4 text-primary" />
              <span className="text-overline text-primary">COMPANY Document Number (Auto-Composed)</span>
            </div>
            <div className="font-mono text-body font-black text-primary bg-card px-3 py-2 rounded-field border border-border tracking-wider">
              {archComposedDocNo}
            </div>
            <p className="text-caption text-muted-foreground mt-1 font-medium">Format: XXXX-ORG-AA-DD-SSS-TTT-RR</p>
          </div>

          <form onSubmit={handleAddArchDrawing} className="space-y-4">

            {/* Row 1: Project + Organization */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-overline text-foreground">
                  Project (XXXX) <span className="text-crit">*</span>
                </Label>
                <Select value={selectedProjForDrawing} onValueChange={setSelectedProjForDrawing}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {pmgProjects.map((p) => (
                      <SelectItem key={p.projectId} value={p.projectId}>
                        {p.projectName} ({p.projectId})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-overline text-foreground">Organization (ORG)</Label>
                <Select value={archOrgCode} onValueChange={setArchOrgCode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {dynamicOrgCodes.map((o) => (
                      <SelectItem key={o.code} value={o.code}>
                        {o.code} - {o.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 2: Area/Zone + Discipline */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-overline text-foreground">
                  Area / Zone (AA) <span className="text-crit">*</span>
                </Label>
                <Select value={archAreaCode} onValueChange={setArchAreaCode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {AREA_CODES.map((a) => (
                      <SelectItem key={a.code} value={a.code}>
                        {a.code} - {a.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-overline text-foreground">Discipline (DD)</Label>
                <Select value="AR" disabled>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DISCIPLINE_CODES.map((d) => (
                      <SelectItem key={d.code} value={d.code}>
                        {d.code} - {d.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 3: Document Type + Revision */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-overline text-foreground">
                  Document Type (TTT) <span className="text-crit">*</span>
                </Label>
                <Select value={archDocTypeCode} onValueChange={setArchDocTypeCode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[...new Set(DOC_TYPE_CODES.map(d => d.category))].map(cat => (
                      <SelectGroup key={cat}>
                        <SelectLabel>{cat}</SelectLabel>
                        {DOC_TYPE_CODES.filter(d => d.category === cat).map(d => (
                          <SelectItem key={d.code} value={d.code}>
                            {d.code} - {d.description}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-overline text-foreground">Revision (RR)</Label>
                <Select value={archRevisionCode} onValueChange={setArchRevisionCode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {REVISION_CODES.map((r) => (
                      <SelectItem key={r.code} value={r.code}>
                        {r.code} - {r.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Sequential Number (Read-only) */}
            <div className="bg-muted rounded-card p-3 border border-border">
              <div className="flex items-center justify-between">
                <span className="text-overline text-muted-foreground">Sequential No (SSS) - Auto</span>
                <span className="font-mono font-black text-primary text-body">{String(archNextSeqNo).padStart(3, "0")}</span>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label className="text-overline text-foreground">
                Description <span className="text-crit">*</span>
              </Label>
              <Input
                type="text"
                required
                placeholder="e.g. MASTER PLAN / PARKING LAYOUT"
                value={dwgDesc}
                onChange={(e) => setDwgDesc(e.target.value)}
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="secondary" onClick={() => setIsArchModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <Save className="w-4 h-4" />
                <span>Add Drawing</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
}
