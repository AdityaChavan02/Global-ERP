import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";
import { useState, useMemo, useEffect } from "react";
import {
  Wrench,
  Search,
  FileText,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  Box,
  Flame,
  CheckSquare,
  Lock,
  Save,
  ShieldCheck,
  Building,
  Kanban,
  X
} from "lucide-react";
import DepartmentDeliverablesSchedule from './DepartmentDeliverablesSchedule';
import DepartmentScrumBoard from './DepartmentScrumBoard';
import { Card, CardHeader, CardTitle, CardContent } from "./ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, AreaChart, Area, XAxis, YAxis, CartesianGrid, Cell } from "recharts";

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

function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className="bg-card rounded-xl border border-border shadow-sm p-5 flex items-start gap-4">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
      <div>
        <p className="text-xs font-semibold text-muted-foreground/70 uppercase tracking-wider mb-0.5">{label}</p>
        <p className="text-2xl font-bold text-foreground">{value}</p>
        <p className="text-caption text-muted-foreground/70 mt-0.5">{sub}</p>
      </div>
    </div>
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

export default function MechanicalDashboard() {
  const [search, setSearch] = useState("");
  const [deliverablesList, setDeliverablesList] = useState<any[]>([]);
  const [selectedProjectDetails, setSelectedProjectDetails] = useState<any | null>(null);
  const [tempLeadName, setTempLeadName] = useState("");
  useEffect(() => {
    if (selectedProjectDetails) {
      setWeeklyStatus("");
      setWeeklyPlan("");
      setIsWeeklyLoading(true);
      const week = getMonThuWeekRange();
      fetch(`/api/pmg/weekly-updates?projectId=${selectedProjectDetails.id}&department=Mechanical&weekIdentifier=${encodeURIComponent(week)}`)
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
          department: "Mechanical",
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

  const fetchDeliverables = async () => {
    try {
      const res = await fetch("/api/pmg/deliverables?department=" + encodeURIComponent("Mechanical"), { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.deliverables)) {
        setDeliverablesList(data.deliverables);
      }
    } catch (err) {
      console.warn("Error fetching deliverables:", err);
    }
  };

  useEffect(() => {
    fetchDeliverables();
  }, []);

  // Fetch Projects from Backend API
  useEffect(() => {
    fetch("/api/pmg/projects", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.projects) && data.projects.length > 0) {
          setPmgProjects(data.projects);
        }
      })
      .catch((err) => console.warn("Using offline state for projects:", err));
  }, []);

  const handleProjectClick = (p: any) => {
    setSelectedProjectDetails(p);
    setTempLeadName(p.leadName);
  };

  const handleSaveLead = async () => {
    if (!selectedProjectDetails) return;
    try {
      const res = await fetch(`/api/pmg/projects/${selectedProjectDetails.id}`, { method: "PATCH",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({ leadMechanical: tempLeadName })
      });
      const data = await res.json();
      if (data.success) {
        setPmgProjects(prev => prev.map(proj => proj.projectId === selectedProjectDetails.id ? { ...proj, leadMechanical: tempLeadName } : proj));
        setSelectedProjectDetails(prev => ({ ...prev, leadName: tempLeadName }));
        alert("Lead Mechanical Engineer updated successfully!");
      }
    } catch (err) {
      console.error("Error saving lead:", err);
      alert("Error saving lead engineer.");
    }
  };
  const [lastRefresh] = useState(new Date().toLocaleTimeString());
  const [activeTab, setActiveTab] = useState<'overview' | 'deliverables' | 'scrum'>('overview');

  // PMG Projects Dynamic State
  const [pmgProjects, setPmgProjects] = useState<PMGProject[]>(() => {
    try {
      const saved = localStorage.getItem("pmg_projects_v3");
      return saved ? JSON.parse(saved) : defaultPmgProjects;
    } catch {
      return defaultPmgProjects;
    }
  });

  const [editCounts, setEditCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    const initialMap: Record<string, number> = {};
    pmgProjects.forEach((p) => {
      initialMap[p.projectId] = p.mechanical;
    });
    setEditCounts(initialMap);
  }, [pmgProjects]);

  const realProjects = useMemo(() => {
    return pmgProjects.map((p) => {
      const nameLower = p.projectName.toLowerCase();
      const isVilla = nameLower.includes("villa");
      const isTransit = nameLower.includes("transit") || nameLower.includes("prologis");
      const isCEAT = nameLower.includes("ceat");
      const isNagpur = nameLower.includes("nagpur");
      const isChakan = nameLower.includes("chakan");
      const isGuyana = nameLower.includes("guyana");

      const projDels = deliverablesList.filter((d: any) => d.projectId === p.projectId);
      const completed = projDels.filter((d: any) => d.status === "Approved" || d.status === "Issued").length;
      const progressPercent = projDels.length > 0 ? Math.round((completed / projDels.length) * 100) : 0;

      return {
        id: p.projectId,
        projectName: p.projectName,
        type: isVilla ? "Residential" : isTransit ? "Infrastructure" : "Commercial",
        location: isChakan ? "Chakan" : isNagpur ? "Nagpur" : isGuyana ? "Guyana" : "Mumbai",
        leadName: p.leadMechanical || (isCEAT ? "Karan Singh" : isTransit ? "Vijay Kumar" : "Rakesh Sharma"),
        progress: progressPercent
      };
    });
  }, [pmgProjects, deliverablesList]);

  const filteredProjects = useMemo(() => {
    return realProjects.filter((p) => {
      const q = search.toLowerCase();
      return !q || p.projectName.toLowerCase().includes(q) || p.location.toLowerCase().includes(q) || p.leadName.toLowerCase().includes(q);
    });
  }, [realProjects, search]);

  const saveMechDeliverables = (projectId: string) => {
    const newMechCount = editCounts[projectId] ?? 0;
    const updated = pmgProjects.map((p) => {
      if (p.projectId === projectId) {
        const totalDrawings = p.architecture + p.structural + newMechCount + p.electrical + p.pheFf;
        return { ...p, mechanical: newMechCount, totalDrawings };
      }
      return p;
    });
    setPmgProjects(updated);
    localStorage.setItem("pmg_projects_v3", JSON.stringify(updated));
  };

  return (
    <div className="bg-muted font-sans selection:bg-primary selection:text-primary-foreground">
      <main className="p-6 lg:p-8">
        <div className="max-w-[1600px] mx-auto space-y-6">
          <div>
            <h1 className="text-lg font-bold text-foreground tracking-wide">Mechanical Department Dashboard</h1>
            <p className="text-xs text-muted-foreground mt-0.5">HVAC & Mechanical HOD Hub · Deliverables Control</p>
          </div>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={<Building className="w-5 h-5 text-orange-600" />} label="PMG Master Projects" value={pmgProjects.length} sub="Reflected from PMG Department" color="bg-orange-50" />
            <StatCard icon={<Wrench className="w-5 h-5 text-blue-600" />} label="HVAC Ducting Layouts" value={14} sub="Chilled water & ventilation" color="bg-blue-50" />
            <StatCard icon={<Flame className="w-5 h-5 text-emerald-600" />} label="Boiler & Utility Specs" value={8} sub="High pressure steam lines" color="bg-emerald-50" />
            <StatCard icon={<CheckSquare className="w-5 h-5 text-amber-600" />} label="Approved Drawings" value={12} sub="Ready for procurement" color="bg-amber-50" />
          </div>

          {/* Tab Navigation */}
          <div className="bg-card rounded-xl border border-border shadow-sm p-1.5 flex items-center gap-1">
            {[
              { key: 'overview', label: 'Overview', icon: <Building className="w-4 h-4" /> },
              { key: 'deliverables', label: 'Deliverables & Deadlines', icon: <FileText className="w-4 h-4" /> },
              { key: 'scrum', label: 'Weekly Scrum', icon: <Kanban className="w-4 h-4" /> },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-primary text-primary-foreground shadow-md'
                    : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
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

              {/* Controls Bar */}
              <div className="bg-card rounded-xl border border-border shadow-sm p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                <h3 className="text-xs font-black text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary" /> Mechanical Projects
                </h3>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-muted-foreground/70 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search projects..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-muted border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              {/* Table Container */}
              <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/75 border-b border-border text-muted-foreground font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-6">Project Name</th>
                        <th className="py-3.5 px-6">Type</th>
                        <th className="py-3.5 px-6">Location</th>
                        <th className="py-3.5 px-6">Lead Mechanical Engineer</th>
                        <th className="py-3.5 px-6">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {filteredProjects.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => handleProjectClick(p)}
                          className="hover:bg-blue-50/30 transition-colors cursor-pointer"
                        >
                          <td className="py-4 px-6 font-semibold text-foreground">{p.projectName}</td>
                          <td className="py-4 px-6">{p.type}</td>
                          <td className="py-4 px-6">{p.location}</td>
                          <td className="py-4 px-6">{p.leadName}</td>
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <div className="w-24 bg-secondary rounded-full h-2">
                                <div className="bg-primary h-2 rounded-full" style={{ width: `${p.progress}%` }} />
                              </div>
                              <span className="text-xs font-bold text-muted-foreground">{p.progress}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
              <div className="grid grid-cols-2 gap-4 bg-muted p-4 rounded-xl border border-border">
                <div>
                  <span className="text-caption font-bold text-muted-foreground/70 uppercase">Project Type</span>
                  <p className="text-sm font-semibold text-foreground">{selectedProjectDetails.type}</p>
                </div>
                <div>
                  <span className="text-caption font-bold text-muted-foreground/70 uppercase">Location</span>
                  <p className="text-sm font-semibold text-foreground">{selectedProjectDetails.location}</p>
                </div>
              </div>

              {/* Lead Assignment */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground block">Assign Lead Mechanical Engineer:</label>
                <div className="flex gap-2">
                  <select
                    value={tempLeadName}
                    onChange={(e) => setTempLeadName(e.target.value)}
                    className="flex-1 bg-muted border border-border rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Select Lead Engineer</option>
                    <option value="Karan Singh">Karan Singh</option>
                    <option value="Vijay Kumar">Vijay Kumar</option>
                    <option value="Rakesh Sharma">Rakesh Sharma</option>
                    <option value="Amit Gupta">Amit Gupta</option>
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
                  Calculated dynamically from approved/issued department deliverables.
                </p>
              </div>

              {/* Deliverables Monitor */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-foreground block">Mechanical Deliverables Checklist:</span>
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
                      {deliverablesList.filter(d => d.projectId === selectedProjectDetails.id).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-muted-foreground/70 italic">No drawing deliverables registered yet</td>
                        </tr>
                      ) : (
                        deliverablesList.filter(d => d.projectId === selectedProjectDetails.id).map(d => (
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
                      1. Current Status (Mechanical Department)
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
                      2. Upcoming Week Plan (Mechanical Department)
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

          {activeTab === 'deliverables' && (
            <DepartmentDeliverablesSchedule department="Mechanical" themeColor="amber" />
          )}

          {activeTab === 'scrum' && (
            <DepartmentScrumBoard department="Mechanical" themeColor="amber" />
          )}
        </div>
      </main>
    </div>
  );
}
