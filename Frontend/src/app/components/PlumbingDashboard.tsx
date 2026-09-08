import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";
import { useState, useMemo, useEffect } from "react";
import {
  Droplets,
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
  X,
  ClipboardList,
  Wrench,
} from "lucide-react";
import DepartmentDeliverablesSchedule from './DepartmentDeliverablesSchedule';
import DepartmentScrumBoard from './DepartmentScrumBoard';
import { DesignInspectionsPanel, DesignMaterialsPanel } from './design/DesignQaPanels';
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

export default function PlumbingDashboard() {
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
      fetch(`/api/pmg/weekly-updates?projectId=${encodeURIComponent(selectedProjectDetails.id)}&department=${encodeURIComponent("PHE&FF")}&weekIdentifier=${encodeURIComponent(week)}`)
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
          department: "PHE&FF",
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
      const res = await fetch("/api/pmg/deliverables?department=" + encodeURIComponent("PHE&FF"), { credentials: "same-origin" });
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
        body: JSON.stringify({ leadPheFf: tempLeadName })
      });
      const data = await res.json();
      if (data.success) {
        setPmgProjects(prev => prev.map(proj => proj.projectId === selectedProjectDetails.id ? { ...proj, leadPheFf: tempLeadName } : proj));
        setSelectedProjectDetails(prev => ({ ...prev, leadName: tempLeadName }));
        alert("Lead PHE & FF Engineer updated successfully!");
      }
    } catch (err) {
      console.error("Error saving lead:", err);
      alert("Error saving lead engineer.");
    }
  };
  const [lastRefresh] = useState(new Date().toLocaleTimeString());
  const [activeTab, setActiveTab] = useState<'overview' | 'deliverables' | 'scrum' | 'inspections' | 'materials'>('overview');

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
      initialMap[p.projectId] = p.pheFf;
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
        leadName: p.leadPheFf || (isCEAT ? "Amit Patel" : isTransit ? "Vikram Rathore" : "Sanjay Shah"),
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

  const savePheFfDeliverables = (projectId: string) => {
    const newPheFfCount = editCounts[projectId] ?? 0;
    const updated = pmgProjects.map((p) => {
      if (p.projectId === projectId) {
        const totalDrawings = p.architecture + p.structural + p.mechanical + p.electrical + newPheFfCount;
        return { ...p, pheFf: newPheFfCount, totalDrawings };
      }
      return p;
    });
    setPmgProjects(updated);
    localStorage.setItem("pmg_projects_v3", JSON.stringify(updated));
  };

  return (
    <div className="selection:bg-primary selection:text-primary-foreground">
      <main className="px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-[1600px] mx-auto space-y-6">
          <div>
            <h1 className="text-page-title text-foreground">Plumbing & Firefighting (PHE & FF) Dashboard</h1>
            <p className="text-caption text-muted-foreground mt-0.5">Sanitary & Fire Protection HOD Hub · Deliverables Control</p>
          </div>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={<Building className="w-5 h-5 text-good" />} label="PMG Master Projects" value={pmgProjects.length} sub="Reflected from PMG Department" color="bg-good-soft" />
            <StatCard icon={<Droplets className="w-5 h-5 text-primary" />} label="PHE Piping Schematics" value={12} sub="Water supply & drainage" color="bg-primary/10" />
            <StatCard icon={<Flame className="w-5 h-5 text-crit" />} label="Fire Hydrant & Sprinkler" value={10} sub="NFPA & NBC compliance" color="bg-crit-soft" />
            <StatCard icon={<CheckSquare className="w-5 h-5 text-good" />} label="Hydro-Test Approved" value={9} sub="Ready for NOC issuance" color="bg-good-soft" />
          </div>

          {/* Tab Navigation */}
          <div className="bg-card border border-border rounded-card shadow-flat p-1.5 flex items-center gap-1">
            {[
              { key: 'overview', label: 'Overview', icon: <Building className="w-4 h-4" /> },
              { key: 'deliverables', label: 'Deliverables & Deadlines', icon: <FileText className="w-4 h-4" /> },
              { key: 'scrum', label: 'Weekly Scrum', icon: <Kanban className="w-4 h-4" /> },
              { key: 'inspections', label: 'Inspections', icon: <ClipboardList className="w-4 h-4" /> },
              { key: 'materials', label: 'Materials', icon: <Wrench className="w-4 h-4" /> },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center gap-2 px-4 py-2.5 text-label rounded-field transition-base cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-primary text-primary-foreground shadow-raised'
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
                  <Layers className="w-4 h-4 text-primary" /> PHE & FF Projects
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
                        <TableHead className="text-overline">Lead PHE & FF Engineer</TableHead>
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
                          <TableCell>{p.leadName}</TableCell>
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
                      <Label className="text-label">Assign Lead PHE & FF Engineer:</Label>
                      <div className="flex gap-2">
                        <Select value={tempLeadName} onValueChange={setTempLeadName}>
                          <SelectTrigger className="flex-1">
                            <SelectValue placeholder="Select Lead Engineer" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Amit Patel">Amit Patel</SelectItem>
                            <SelectItem value="Vikram Rathore">Vikram Rathore</SelectItem>
                            <SelectItem value="Sanjay Shah">Sanjay Shah</SelectItem>
                            <SelectItem value="Hitesh Joshi">Hitesh Joshi</SelectItem>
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
                        Calculated dynamically from approved/issued department deliverables.
                      </p>
                    </div>

                    {/* Deliverables Monitor */}
                    <div className="space-y-3">
                      <span className="text-label text-foreground block">PHE & FF Deliverables Checklist:</span>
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
                            {deliverablesList.filter(d => d.projectId === selectedProjectDetails.id).length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={4} className="py-6 text-center text-muted-foreground/70 italic">No drawing deliverables registered yet</TableCell>
                              </TableRow>
                            ) : (
                              deliverablesList.filter(d => d.projectId === selectedProjectDetails.id).map(d => (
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
                            1. Current Status (PHE & FF Department)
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
                            2. Upcoming Week Plan (PHE & FF Department)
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

          {activeTab === 'deliverables' && (
            <DepartmentDeliverablesSchedule department="PHE&FF" themeColor="teal" />
          )}

          {activeTab === 'scrum' && (
            <DepartmentScrumBoard department="PHE&FF" themeColor="teal" />
          )}

          {activeTab === 'inspections' && (
            <DesignInspectionsPanel department="PHE&FF" projects={pmgProjects.map((p) => ({ projectId: p.projectId, projectName: p.projectName }))} />
          )}

          {activeTab === 'materials' && (
            <DesignMaterialsPanel department="PHE&FF" projects={pmgProjects.map((p) => ({ projectId: p.projectId, projectName: p.projectName }))} />
          )}
        </div>
      </main>
    </div>
  );
}
