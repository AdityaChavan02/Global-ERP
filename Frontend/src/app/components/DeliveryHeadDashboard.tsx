import React, { useState, useEffect, useMemo } from "react";
import {
  FileText, CheckCircle2, AlertCircle, Calendar, ArrowLeft,
  RefreshCw, Clock, Search, Send, Check, ShieldAlert, AlertTriangle, Info,
} from "lucide-react";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";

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
    <div className="bg-muted dark:bg-background text-foreground dark:text-muted-foreground font-sans transition-colors duration-300">
      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-wide">Delivery Head Dashboard</h1>
            <span className="inline-block mt-1 bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 text-xs px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800/50 font-bold uppercase tracking-wider">
              Project Delivery Head
            </span>
          </div>
          <button
            onClick={fetchData}
            className="p-2 text-muted-foreground hover:text-foreground dark:text-muted-foreground dark:hover:text-primary-foreground rounded-lg hover:bg-muted dark:hover:bg-muted transition-colors"
            title="Refresh Data"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic Weekly Portal Banner */}
        <div className="bg-gradient-to-r from-indigo-50 via-muted to-blue-50 dark:from-indigo-950 dark:via-muted dark:to-blue-950 p-6 rounded-2xl border border-indigo-200 dark:border-indigo-800/30 shadow-sm dark:shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4 transition-colors duration-300">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground dark:text-primary-foreground flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>Client Delivery Verification Cycle</span>
            </h2>
            <p className="text-sm text-muted-foreground dark:text-indigo-200 mt-1 font-medium">
              Review approved department deliverables and submit delivery remarks for the weekly presentation.
            </p>
          </div>
          <div className="flex flex-col items-start md:items-end gap-1.5">
            <span className="bg-card dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 text-xs px-3 py-1 rounded-lg font-mono font-bold border border-indigo-200 dark:border-indigo-700/50 shadow-sm dark:shadow-none">
              {currentWeek}
            </span>
            <span className="text-caption text-indigo-600 dark:text-indigo-300 font-bold uppercase tracking-widest flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
              PPT Update Sync: Active
            </span>
          </div>
        </div>

        {/* Info Box */}
        <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/30 p-4 rounded-xl flex gap-3 text-sm text-blue-800 dark:text-blue-200 transition-colors duration-300">
          <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block text-blue-900 dark:text-blue-100">Company to Client Delivery Gatekeeper</span>
            As the Delivery Head, your role is to verify the status of HOD-approved drawings and fill the client-facing **Remarks** for the presentation. These weekly remarks will directly map into the final progress slide table presented to the client.
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-card dark:bg-card p-6 rounded-2xl border border-border dark:border-border shadow-sm dark:shadow-md transition-colors duration-300">
            <span className="text-caption font-bold text-muted-foreground/70 dark:text-muted-foreground uppercase tracking-widest block">Total Active Projects</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-extrabold text-foreground dark:text-primary-foreground">{stats.totalProj}</span>
              <span className="text-xs text-muted-foreground font-semibold">registered</span>
            </div>
          </div>
          
          <div className="bg-card dark:bg-card p-6 rounded-2xl border border-border dark:border-border shadow-sm dark:shadow-md transition-colors duration-300">
            <span className="text-caption font-bold text-muted-foreground/70 dark:text-muted-foreground uppercase tracking-widest block">Completed Weekly Remarks</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">{stats.completedRemarks}</span>
              <span className="text-xs text-muted-foreground font-semibold">of {stats.totalProj} mapped</span>
            </div>
            <div className="w-full bg-muted dark:bg-card rounded-full h-1.5 mt-3.5">
              <div 
                className="bg-indigo-600 dark:bg-indigo-500 h-1.5 rounded-full transition-all duration-500" 
                style={{ width: `${stats.totalProj > 0 ? (stats.completedRemarks / stats.totalProj) * 100 : 0}%` }}
              />
            </div>
          </div>

          <div className="bg-card dark:bg-card p-6 rounded-2xl border border-border dark:border-border shadow-sm dark:shadow-md transition-colors duration-300">
            <span className="text-caption font-bold text-muted-foreground/70 dark:text-muted-foreground uppercase tracking-widest block">Company Delivery Index</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">{stats.avgProgress}%</span>
              <span className="text-xs text-muted-foreground font-semibold">avg progress</span>
            </div>
            <div className="w-full bg-muted dark:bg-card rounded-full h-1.5 mt-3.5">
              <div 
                className="bg-emerald-600 dark:bg-emerald-500 h-1.5 rounded-full transition-all duration-500" 
                style={{ width: `${stats.avgProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Analytics Grid */}
        <div className="grid grid-cols-1 gap-6 my-6">
          {/* Chart: Project Completion Overview */}
          <div className="bg-card dark:bg-card p-6 rounded-2xl border border-border dark:border-border shadow-sm transition-colors duration-300">
            <h3 className="text-sm font-bold text-foreground dark:text-muted-foreground mb-4 uppercase tracking-wider">Project Completion Overview</h3>
            <ChartContainer
              config={{
                progress: { label: "Completion (%)", color: "hsl(220 70% 50%)" }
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
                <Bar dataKey="progress" fill="var(--color-progress)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </div>
        </div>

        {/* Project List / Grid */}
        <div className="bg-card dark:bg-card rounded-2xl border border-border dark:border-border shadow-sm dark:shadow-md overflow-hidden transition-colors duration-300">
          <div className="p-6 border-b border-border dark:border-border flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
            <div>
              <h3 className="text-base font-bold text-foreground dark:text-primary-foreground">Monitoring Registry</h3>
              <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">Select any project to input delivery remarks, review HOD status, and verify client readiness.</p>
            </div>
            
            {/* Search */}
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 dark:text-muted-foreground" />
              <input
                type="text"
                placeholder="Search projects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-muted dark:bg-card border border-border dark:border-border rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-foreground dark:text-muted-foreground placeholder:text-muted-foreground dark:placeholder:text-muted-foreground transition-colors"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-muted dark:bg-card text-muted-foreground dark:text-muted-foreground font-bold border-b border-border dark:border-border transition-colors">
                <tr>
                  <th className="p-4 w-16 text-center">Sr.No</th>
                  <th className="p-4">Project Details</th>
                  <th className="p-4">Delivery Progress</th>
                  <th className="p-4">Delivery Status</th>
                  <th className="p-4">Weekly Delivery Remarks</th>
                  <th className="p-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border dark:divide-border/60 font-medium">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-muted-foreground/70 dark:text-muted-foreground italic">
                      Fetching projects and delivery milestones...
                    </td>
                  </tr>
                ) : filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-muted-foreground/70 dark:text-muted-foreground italic">
                      No matching projects registered.
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((p, idx) => {
                    const remark = weeklyRemarks[p.projectId] || "";
                    return (
                      <tr key={p.id || p.projectId} className="hover:bg-blue-50/20 dark:hover:bg-blue-900/5 transition-colors border-b border-border dark:border-border/60">
                        <td className="p-4 text-center font-mono text-muted-foreground/70 dark:text-muted-foreground">{idx + 1}</td>
                        <td className="p-4">
                          <span className="font-bold text-foreground dark:text-primary-foreground block text-sm">{p.projectName}</span>
                          <span className="text-caption text-muted-foreground block mt-0.5">Code: {p.projectId} • {p.location || "N/A"}</span>
                        </td>
                        <td className="p-4 w-52">
                          <div className="flex items-center gap-2">
                            <div className="flex-grow bg-secondary dark:bg-card rounded-full h-2 max-w-[120px]">
                              <div 
                                className="bg-blue-600 dark:bg-blue-500 h-2 rounded-full" 
                                style={{ width: `${p.progress}%` }}
                              />
                            </div>
                            <span className="font-bold text-foreground dark:text-muted-foreground">{p.progress}%</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded text-caption font-bold ${
                            p.status === "Completed" ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40" :
                            p.status === "Delayed" ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40" :
                            "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40"
                          }`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="p-4 max-w-sm">
                          {remark ? (
                            <p className="truncate text-foreground dark:text-muted-foreground italic" title={remark}>{remark}</p>
                          ) : (
                            <span className="text-muted-foreground/70 dark:text-muted-foreground italic">No remark saved for this week</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <button
                            onClick={() => setSelectedProject(p)}
                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-primary-foreground rounded-lg font-bold shadow-sm transition-all text-caption cursor-pointer"
                          >
                            Edit Remarks
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Project details & Remarks Submission Modal */}
      {selectedProject && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card dark:bg-card rounded-2xl shadow-2xl border border-border dark:border-border w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in duration-200 max-h-[90vh] flex flex-col transition-colors duration-350">
            
            {/* Modal Header */}
            <div className="bg-muted dark:bg-card p-5 border-b border-border dark:border-border flex items-center justify-between transition-colors">
              <div>
                <h4 className="text-base font-extrabold text-foreground dark:text-primary-foreground flex items-center gap-2">
                  <span>Verify Project Delivery: {selectedProject.projectName}</span>
                  <span className="text-caption font-normal text-muted-foreground font-mono">({selectedProject.projectId})</span>
                </h4>
                <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">Review department status updates and input weekly client remarks.</p>
              </div>
              <button 
                onClick={() => setSelectedProject(null)}
                className="text-muted-foreground/70 hover:text-foreground dark:hover:text-primary-foreground hover:bg-muted dark:hover:bg-muted p-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="p-6 overflow-y-auto space-y-6 flex-grow">
              
              {/* Delivery Head Remarks Box */}
              <div className="bg-blue-50/30 dark:bg-card p-5 rounded-2xl border border-blue-100 dark:border-blue-900/20 space-y-4 transition-colors">
                <span className="text-xs font-bold text-blue-700 dark:text-blue-300 block uppercase tracking-wider flex items-center justify-between">
                  <span>Weekly Delivery Remarks (PPT Remarks Column)</span>
                  <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 text-caption px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800/40 font-mono font-bold">
                    {currentWeek}
                  </span>
                </span>
                
                <textarea
                  value={currentRemarkInput}
                  onChange={(e) => setCurrentRemarkInput(e.target.value)}
                  placeholder="Insert the official delivery remarks here (e.g. 'Waiting for client review', 'MEP drawings in final stage', 'Drawings delayed due to client boundary modifications')."
                  className="w-full bg-card dark:bg-background border border-border dark:border-border rounded-xl px-4 py-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 h-28 resize-none text-foreground dark:text-muted-foreground placeholder:text-muted-foreground dark:placeholder:text-muted-foreground leading-relaxed transition-colors"
                />

                <div className="flex justify-between items-center">
                  <span className="text-caption text-muted-foreground dark:text-muted-foreground italic">
                    Remarks will appear exactly as bullet points in the progress table slide.
                  </span>
                  <button
                    onClick={handleSaveRemark}
                    disabled={isSaving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-750 disabled:bg-blue-700/50 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSaving ? (
                      <>Saving...</>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Save Remarks
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* HOD Status Overview section */}
              <div className="space-y-3">
                <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground dark:text-muted-foreground">Department HOD Weekly Submissions</h5>
                
                {hodUpdates.length === 0 ? (
                  <div className="bg-muted dark:bg-card/40 p-5 rounded-xl border border-border dark:border-border text-center text-xs text-muted-foreground/70 dark:text-muted-foreground italic">
                    No department HODs have filled weekly status comments yet for this cycle.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {hodUpdates.map((up: any) => (
                      <div key={up.id} className="bg-muted dark:bg-card/40 p-4 rounded-xl border border-border dark:border-border/80 space-y-2 transition-colors">
                        <div className="flex items-center justify-between border-b border-border dark:border-border/60 pb-2">
                          <span className="font-bold text-indigo-700 dark:text-indigo-300 text-xs">{up.department} Department</span>
                          <span className="text-caption text-muted-foreground/70 dark:text-muted-foreground font-medium">Updated {new Date(up.updatedAt).toLocaleDateString()}</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div>
                            <span className="text-caption font-bold text-muted-foreground dark:text-muted-foreground uppercase">Current Status</span>
                            <p className="mt-1 text-foreground dark:text-muted-foreground whitespace-pre-wrap leading-relaxed">
                              {up.currentStatus || <span className="text-muted-foreground dark:text-muted-foreground italic">No status details submitted</span>}
                            </p>
                          </div>
                          <div>
                            <span className="text-caption font-bold text-muted-foreground dark:text-muted-foreground uppercase">Upcoming Week Plan</span>
                            <p className="mt-1 text-foreground dark:text-muted-foreground whitespace-pre-wrap leading-relaxed">
                              {up.upcomingPlan || <span className="text-muted-foreground dark:text-muted-foreground italic">No upcoming plan details submitted</span>}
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
                <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground dark:text-muted-foreground">Approved Drawings Checklist</h5>
                <div className="bg-muted dark:bg-card border border-border dark:border-border rounded-xl overflow-hidden text-xs transition-colors">
                  <table className="w-full text-left">
                    <thead className="bg-muted dark:bg-card text-muted-foreground dark:text-muted-foreground font-bold border-b border-border dark:border-border transition-colors">
                      <tr>
                        <th className="py-2.5 px-3">Drawing Number</th>
                        <th className="py-2.5 px-3">Discipline</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3">Deadline</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border dark:divide-border/60 font-medium text-muted-foreground dark:text-muted-foreground">
                      {deliverables.filter(d => d.projectId === selectedProject.projectId).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-muted-foreground italic">
                            No drawings listed for this project.
                          </td>
                        </tr>
                      ) : (
                        deliverables.filter(d => d.projectId === selectedProject.projectId).map(d => (
                          <tr key={d.id} className="hover:bg-muted/50 dark:hover:bg-muted/30">
                            <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-primary">{d.drawingNo}</td>
                            <td className="py-2.5 px-3 text-caption font-bold text-muted-foreground/70">{d.department}</td>
                            <td className="py-2.5 px-3 text-muted-foreground dark:text-muted-foreground">{d.description}</td>
                            <td className="py-2.5 px-3 font-mono text-muted-foreground/70 dark:text-muted-foreground">{d.deadline || "—"}</td>
                            <td className="py-2.5 px-3">
                              <span className={`px-2 py-0.5 rounded text-caption font-bold ${
                                d.status === "Approved" ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40" :
                                d.status === "Issued" ? "bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40" :
                                d.status === "In Progress" ? "bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40" :
                                "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40"
                              }`}>
                                {d.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-muted dark:bg-card p-4 border-t border-border dark:border-border flex justify-end transition-colors">
              <button 
                onClick={() => setSelectedProject(null)}
                className="px-4 py-2 border border-border dark:border-border hover:bg-muted dark:hover:bg-muted text-foreground dark:text-muted-foreground text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Close Portal
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
