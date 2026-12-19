import { useState, useEffect, useMemo } from "react";
import { InsightsSection } from "./ui/insights-section";
import {
  Calendar, ArrowLeft, RefreshCw, Search, Send, Info,
} from "lucide-react";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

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

const projectStatusVariant = (s: string): "success" | "critical" | "warning" =>
  s === "Completed" ? "success" : s === "Delayed" ? "critical" : "warning";

const drawingStatusVariant = (s: string): "success" | "secondary" | "outline" | "warning" =>
  s === "Approved" ? "success" : s === "Issued" ? "outline" : s === "In Progress" ? "secondary" : "warning";

export default function DeliveryHeadDashboard() {
  const [search, setSearch] = useState("");
  const [pmgProjects, setPmgProjects] = useState<any[]>([]);
  const [deliverables, setDeliverables] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<any | null>(null);

  // Weekly Delivery Remarks & HOD status state
  const [weeklyRemarks, setWeeklyRemarks] = useState<Record<string, string>>({});
  const [currentRemarkInput, setCurrentRemarkInput] = useState("");
  const [hodUpdates, setHodUpdates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const currentWeek = useMemo(() => getMonThuWeekRange(), []);

  // Fetch all data
  const fetchData = async () => {
    setIsLoading(true);
    try {
      // Fetch projects
      const projRes = await fetch("/api/pmg/projects", { credentials: "same-origin" });
      const projData = await projRes.json();
      if (projData.success && Array.isArray(projData.projects)) {
        setPmgProjects(projData.projects);
      }

      // Fetch deliverables to compute progress
      const delRes = await fetch("/api/pmg/deliverables", { credentials: "same-origin" });
      const delData = await delRes.json();
      if (delData.success && Array.isArray(delData.deliverables)) {
        setDeliverables(delData.deliverables);
      }

      // Fetch existing delivery head remarks for the current week
      const remRes = await fetch(`/api/pmg/delivery-remarks?weekIdentifier=${encodeURIComponent(currentWeek)}`);
      const remData = await remRes.json();
      if (remData.success && Array.isArray(remData.remarks)) {
        const mapping: Record<string, string> = {};
        remData.remarks.forEach((rem: any) => {
          mapping[rem.projectId] = rem.remark;
        });
        setWeeklyRemarks(mapping);
      }
    } catch (err) {
      console.error("Error loading delivery head data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [currentWeek]);

  // Load HOD updates and specific project remarks when a project is selected
  useEffect(() => {
    if (selectedProject) {
      setCurrentRemarkInput(weeklyRemarks[selectedProject.projectId] || "");
      // Fetch HOD updates for this project and current week
      fetch(`/api/pmg/weekly-updates?projectId=${selectedProject.projectId}&weekIdentifier=${encodeURIComponent(currentWeek)}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && Array.isArray(data.updates)) {
            setHodUpdates(data.updates);
          } else {
            setHodUpdates([]);
          }
        })
        .catch(err => {
          console.error("Error loading HOD updates:", err);
          setHodUpdates([]);
        });
    }
  }, [selectedProject, weeklyRemarks, currentWeek]);

  const handleSaveRemark = async () => {
    if (!selectedProject) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/pmg/delivery-remarks", { credentials: "same-origin",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: selectedProject.projectId,
          weekIdentifier: currentWeek,
          remark: currentRemarkInput
        })
      });
      const data = await res.json();
      if (data.success) {
        setWeeklyRemarks(prev => ({
          ...prev,
          [selectedProject.projectId]: currentRemarkInput
        }));
        alert("Delivery Head Remark saved successfully!");
      } else {
        alert("Failed to save remark: " + data.error);
      }
    } catch (err: any) {
      alert("Error saving remark: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Compute stats dynamically
  const stats = useMemo(() => {
    const totalProj = pmgProjects.length;
    const completedRemarks = Object.keys(weeklyRemarks).length;

    // Average progress
    let sumProgress = 0;
    pmgProjects.forEach(p => {
      const projD = deliverables.filter(d => d.projectId === p.projectId);
      if (projD.length > 0) {
        const approved = projD.filter(d => d.status === "Approved").length;
        sumProgress += (approved / projD.length) * 100;
      } else {
        sumProgress += p.progress || 0;
      }
    });
    const avgProgress = totalProj > 0 ? Math.round(sumProgress / totalProj) : 0;

    return {
      totalProj,
      completedRemarks,
      avgProgress
    };
  }, [pmgProjects, deliverables, weeklyRemarks]);

  // Project progress mapping
  const computedProjects = useMemo(() => {
    return pmgProjects.map(p => {
      const projD = deliverables.filter(d => d.projectId === p.projectId);
      let progressVal = p.progress || 0;
      let statusVal = "On Track";

      if (projD.length > 0) {
        const approved = projD.filter(d => d.status === "Approved").length;
        progressVal = Math.round((approved / projD.length) * 100);

        // Overdue detection
        const overdueD = projD.filter(d => d.status !== "Approved" && d.deadline && new Date(d.deadline) < new Date());
        if (overdueD.length > 0) {
          statusVal = "Delayed";
        } else if (progressVal === 100) {
          statusVal = "Completed";
        }
      }

      return {
        ...p,
        progress: progressVal,
        status: statusVal
      };
    });
  }, [pmgProjects, deliverables]);

  const filteredProjects = useMemo(() => {
    return computedProjects.filter(p =>
      p.projectName.toLowerCase().includes(search.toLowerCase()) ||
      p.projectId.includes(search)
    );
  }, [computedProjects, search]);

  return (
    <div className="text-foreground">
      <main className="flow-children max-w-7xl mx-auto px-6 py-8 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-page-title">Delivery Head Dashboard</h1>
            <Badge variant="secondary" className="mt-1">Project Delivery Head</Badge>
          </div>
          <Button variant="ghost" size="icon" onClick={fetchData} title="Refresh Data">
            <RefreshCw className="w-5 h-5" />
          </Button>
        </div>

        {/* Dynamic Weekly Portal Banner */}
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-6 flex flex-col @lg:flex-row @lg:items-center @lg:justify-between gap-4">
            <div>
              <h2 className="text-section text-foreground flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary" />
                <span>Client Delivery Verification Cycle</span>
              </h2>
              <p className="text-body text-muted-foreground mt-1">
                Review approved department deliverables and submit delivery remarks for the weekly presentation.
              </p>
            </div>
            <div className="flex flex-col items-start @lg:items-end gap-1.5">
              <span className="bg-card text-primary text-caption px-3 py-1 rounded-field font-mono font-semibold border border-primary/20">
                {currentWeek}
              </span>
              <span className="text-overline text-primary flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-good animate-ping"></span>
                PPT Update Sync: Active
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Info Box */}
        <div className="bg-primary/5 border border-primary/20 p-4 rounded-card flex gap-3 text-body text-foreground">
          <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
          <div>
            <span className="text-label block">Company to Client Delivery Gatekeeper</span>
            As the Delivery Head, your role is to verify the status of HOD-approved drawings and fill the client-facing <strong>Remarks</strong> for the presentation. These weekly remarks will directly map into the final progress slide table presented to the client.
          </div>
        </div>

        <InsightsSection id="delivery-head">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 @lg:grid-cols-3 gap-6">
          <Card>
            <CardContent className="p-6">
              <span className="text-overline text-muted-foreground block">Total Active Projects</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-display text-foreground">{stats.totalProj}</span>
                <span className="text-caption text-muted-foreground">registered</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <span className="text-overline text-muted-foreground block">Completed Weekly Remarks</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-display text-primary">{stats.completedRemarks}</span>
                <span className="text-caption text-muted-foreground">of {stats.totalProj} mapped</span>
              </div>
              <div className="w-full bg-muted rounded-full h-1.5 mt-3.5">
                <div
                  className="bg-primary h-1.5 rounded-full transition-all duration-500"
                  style={{ width: `${stats.totalProj > 0 ? (stats.completedRemarks / stats.totalProj) * 100 : 0}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <span className="text-overline text-muted-foreground block">Company Delivery Index</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-display text-good">{stats.avgProgress}%</span>
                <span className="text-caption text-muted-foreground">avg progress</span>
              </div>
              <div className="w-full bg-muted rounded-full h-1.5 mt-3.5">
                <div
                  className="bg-good h-1.5 rounded-full transition-all duration-500"
                  style={{ width: `${stats.avgProgress}%` }}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        </InsightsSection>
        {/* Analytics Grid */}
        <div className="grid grid-cols-1 gap-6 my-6">
          <Card>
            <CardContent className="p-6">
              <h3 className="text-overline text-foreground mb-4">Project Completion Overview</h3>
              <ChartContainer
                config={{
                  progress: { label: "Completion (%)", color: "var(--chart-1)" }
                }}
                className="h-[300px] w-full"
              >
                <BarChart data={computedProjects.map(p => ({
                  name: p.projectName,
                  progress: p.progress
                }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" />
                  <YAxis domain={[0, 100]} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="progress" fill="var(--color-progress)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>

        {/* Project List / Grid */}
        <Card className="overflow-hidden">
          <div className="p-6 border-b border-border flex flex-col @lg:flex-row @lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-section text-foreground">Monitoring Registry</h3>
              <p className="text-caption text-muted-foreground mt-1">Select any project to input delivery remarks, review HOD status, and verify client readiness.</p>
            </div>

            {/* Search */}
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 z-10" />
              <Input
                type="text"
                placeholder="Search projects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 text-center">Sr.No</TableHead>
                  <TableHead>Project Details</TableHead>
                  <TableHead>Delivery Progress</TableHead>
                  <TableHead>Delivery Status</TableHead>
                  <TableHead>Weekly Delivery Remarks</TableHead>
                  <TableHead className="text-center">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-muted-foreground/70 italic">
                      Fetching projects and delivery milestones...
                    </TableCell>
                  </TableRow>
                ) : filteredProjects.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-muted-foreground/70 italic">
                      No matching projects registered.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredProjects.map((p, idx) => {
                    const remark = weeklyRemarks[p.projectId] || "";
                    return (
                      <TableRow key={p.id || p.projectId}>
                        <TableCell className="text-center font-mono text-muted-foreground/70">{idx + 1}</TableCell>
                        <TableCell>
                          <span className="text-label text-foreground block">{p.projectName}</span>
                          <span className="text-caption text-muted-foreground block mt-0.5">Code: {p.projectId} • {p.location || "N/A"}</span>
                        </TableCell>
                        <TableCell className="w-52">
                          <div className="flex items-center gap-2">
                            <div className="flex-grow bg-secondary rounded-full h-2 max-w-[120px]">
                              <div
                                className="bg-primary h-2 rounded-full"
                                style={{ width: `${p.progress}%` }}
                              />
                            </div>
                            <span className="text-label text-foreground tabular">{p.progress}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={projectStatusVariant(p.status)}>{p.status}</Badge>
                        </TableCell>
                        <TableCell className="max-w-sm">
                          {remark ? (
                            <p className="truncate text-foreground italic" title={remark}>{remark}</p>
                          ) : (
                            <span className="text-muted-foreground/70 italic">No remark saved for this week</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" onClick={() => setSelectedProject(p)}>Edit Remarks</Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </main>

      {/* Project details & Remarks Submission Modal */}
      <Dialog open={!!selectedProject} onOpenChange={(open) => { if (!open) setSelectedProject(null); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {selectedProject && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>Verify Project Delivery: {selectedProject.projectName}</span>
                  <span className="text-caption font-normal text-muted-foreground font-mono">({selectedProject.projectId})</span>
                </DialogTitle>
                <p className="text-caption text-muted-foreground">Review department status updates and input weekly client remarks.</p>
              </DialogHeader>

              <div className="space-y-6">
                {/* Delivery Head Remarks Box */}
                <div className="bg-primary/5 p-5 rounded-card border border-primary/20 space-y-4">
                  <span className="text-overline text-primary flex items-center justify-between">
                    <span>Weekly Delivery Remarks (PPT Remarks Column)</span>
                    <span className="bg-primary/10 text-primary text-caption px-2.5 py-0.5 rounded-pill border border-primary/20 font-mono font-semibold">
                      {currentWeek}
                    </span>
                  </span>

                  <Textarea
                    value={currentRemarkInput}
                    onChange={(e) => setCurrentRemarkInput(e.target.value)}
                    placeholder="Insert the official delivery remarks here (e.g. 'Waiting for client review', 'MEP drawings in final stage', 'Drawings delayed due to client boundary modifications')."
                    className="h-28 resize-none leading-relaxed"
                  />

                  <div className="flex justify-between items-center">
                    <span className="text-caption text-muted-foreground italic">
                      Remarks will appear exactly as bullet points in the progress table slide.
                    </span>
                    <Button onClick={handleSaveRemark} disabled={isSaving}>
                      {isSaving ? "Saving..." : <><Send className="w-3.5 h-3.5" /> Save Remarks</>}
                    </Button>
                  </div>
                </div>

                {/* HOD Status Overview section */}
                <div className="space-y-3">
                  <h5 className="text-overline text-muted-foreground">Department HOD Weekly Submissions</h5>

                  {hodUpdates.length === 0 ? (
                    <div className="bg-muted p-5 rounded-card border border-border text-center text-caption text-muted-foreground/70 italic">
                      No department HODs have filled weekly status comments yet for this cycle.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4">
                      {hodUpdates.map((up: any) => (
                        <div key={up.id} className="bg-muted p-4 rounded-card border border-border space-y-2">
                          <div className="flex items-center justify-between border-b border-border pb-2">
                            <span className="text-label text-primary">{up.department} Department</span>
                            <span className="text-caption text-muted-foreground/70">Updated {new Date(up.updatedAt).toLocaleDateString("en-GB")}</span>
                          </div>
                          <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4 text-body">
                            <div>
                              <span className="text-overline text-muted-foreground">Current Status</span>
                              <p className="mt-1 text-foreground whitespace-pre-wrap leading-relaxed">
                                {up.currentStatus || <span className="text-muted-foreground italic">No status details submitted</span>}
                              </p>
                            </div>
                            <div>
                              <span className="text-overline text-muted-foreground">Upcoming Week Plan</span>
                              <p className="mt-1 text-foreground whitespace-pre-wrap leading-relaxed">
                                {up.upcomingPlan || <span className="text-muted-foreground italic">No upcoming plan details submitted</span>}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Deliverable drawing validation section */}
                <div className="space-y-3">
                  <h5 className="text-overline text-muted-foreground">Approved Drawings Checklist</h5>
                  <div className="border border-border rounded-card overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Drawing Number</TableHead>
                          <TableHead>Discipline</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Deadline</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {deliverables.filter(d => d.projectId === selectedProject.projectId).length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="py-6 text-center text-muted-foreground italic">
                              No drawings listed for this project.
                            </TableCell>
                          </TableRow>
                        ) : (
                          deliverables.filter(d => d.projectId === selectedProject.projectId).map(d => (
                            <TableRow key={d.id}>
                              <TableCell className="font-mono font-semibold text-primary">{d.drawingNo}</TableCell>
                              <TableCell className="text-caption font-semibold text-muted-foreground/70">{d.department}</TableCell>
                              <TableCell className="text-muted-foreground">{d.description}</TableCell>
                              <TableCell className="font-mono text-muted-foreground/70">{d.deadline || "-"}</TableCell>
                              <TableCell>
                                <Badge variant={drawingStatusVariant(d.status)}>{d.status}</Badge>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedProject(null)}>
                  <ArrowLeft className="w-4 h-4" /> Close Portal
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
