import React, { useState, useEffect } from "react";
import {
  Kanban,
  ListTodo,
  Clock,
  CheckCircle2,
  Plus,
  Pencil,
  Trash2,
  ArrowRight,
  RotateCcw,
  Calendar,
  X,
  Save,
  Filter,
  Check,
  RefreshCw
} from "lucide-react";
import { REVISION_CODES } from "../constants/documentNumberStandard";

interface DepartmentScrumBoardProps {
  department: "Architecture" | "Structural" | "Mechanical" | "Electrical" | "PHE&FF";
  themeColor?: "purple" | "blue" | "indigo" | "amber" | "teal";
}

interface ScrumTask {
  id: string;
  projectId: string;
  projectName: string;
  task: string;
  department: string;
  assignedTo: string;
  dueDate: string;
  status: "TO DO" | "DOING" | "DONE";
  source?: string;
  deliverableId?: string;
  movedBy?: string;
}

interface DeliverableItem {
  id: string;
  drawingNo: string;
  description: string;
  department: string;
  projectId: string;
  projectName: string;
  deadline?: string;
  status: string;
}

interface PMGProject {
  projectId: string;
  projectName: string;
}

export default function DepartmentScrumBoard({
  department,
  themeColor = "blue",
}: DepartmentScrumBoardProps) {
  const [tasks, setTasks] = useState<ScrumTask[]>([]);
  const [weeklyDeliverables, setWeeklyDeliverables] = useState<DeliverableItem[]>([]);
  const [allDeliverables, setAllDeliverables] = useState<DeliverableItem[]>([]);
  const [projects, setProjects] = useState<PMGProject[]>([]);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ScrumTask | null>(null);

  // Revision / Reschedule State
  const [isRevisionModalOpen, setIsRevisionModalOpen] = useState(false);
  const [revisingTask, setRevisingTask] = useState<ScrumTask | null>(null);
  const [revisingDeliverable, setRevisingDeliverable] = useState<DeliverableItem | null>(null);
  const [newDeadline, setNewDeadline] = useState("");
  const [newRevision, setNewRevision] = useState("R1");
  
  // Form State
  const [taskDesc, setTaskDesc] = useState("");
  const [selectedProject, setSelectedProject] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<"TO DO" | "DOING" | "DONE">("TO DO");

  // Fetch Data
  const fetchData = async () => {
    try {
      const [tasksRes, deliverablesRes, projectsRes, allDelivsRes] = await Promise.all([
        fetch(`/api/pmg/scrum-tasks?department=${encodeURIComponent(department)}`),
        fetch(`/api/pmg/deliverables/weekly?department=${encodeURIComponent(department)}`),
        fetch("/api/pmg/projects", { credentials: "same-origin" }),
        fetch(`/api/pmg/deliverables?department=${encodeURIComponent(department)}`)
      ]);

      const tasksData = await tasksRes.json();
      if (tasksData.success && Array.isArray(tasksData.tasks)) {
        setTasks(tasksData.tasks);
      }

      const deliverablesData = await deliverablesRes.json();
      if (deliverablesData.success && Array.isArray(deliverablesData.deliverables)) {
        setWeeklyDeliverables(deliverablesData.deliverables);
      }

      const allDelivsData = await allDelivsRes.json();
      if (allDelivsData.success && Array.isArray(allDelivsData.deliverables)) {
        setAllDeliverables(allDelivsData.deliverables);
      }

      const projectsData = await projectsRes.json();
      if (projectsData.success && Array.isArray(projectsData.projects)) {
        setProjects(projectsData.projects);
        if (projectsData.projects.length > 0 && !selectedProject) {
          setSelectedProject(projectsData.projects[0].projectId);
        }
      }
    } catch (err) {
      console.warn("Error fetching scrum board data:", err);
    }
  };

  useEffect(() => {
    fetchData();
  }, [department]);

  // Handlers
  const openAddModal = () => {
    setEditingTask(null);
    setTaskDesc("");
    setAssignedTo("");
    setDueDate("");
    setStatus("TO DO");
    if (projects.length > 0) setSelectedProject(projects[0].projectId);
    setIsModalOpen(true);
  };

  const openEditModal = (task: ScrumTask) => {
    setEditingTask(task);
    setTaskDesc(task.task);
    setSelectedProject(task.projectId);
    setAssignedTo(task.assignedTo);
    setDueDate(task.dueDate);
    setStatus(task.status);
    setIsModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskDesc.trim() || !selectedProject || !assignedTo.trim()) return;

    const matchedProj = projects.find((p) => p.projectId === selectedProject);
    const projectName = matchedProj ? matchedProj.projectName : "";

    const taskPayload = {
      projectId: selectedProject,
      projectName,
      task: taskDesc.trim(),
      department,
      assignedTo: assignedTo.trim(),
      dueDate,
      status,
    };

    try {
      if (editingTask && editingTask.id) {
        const res = await fetch(`/api/pmg/scrum-tasks/${editingTask.id}`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskPayload),
        });
        const data = await res.json();
        if (data.success) {
          setTasks((prev) => prev.map((t) => (t.id === editingTask.id ? { ...t, ...taskPayload } : t)));
        }
      } else {
        const res = await fetch("/api/pmg/scrum-tasks", { credentials: "same-origin",
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskPayload),
        });
        const data = await res.json();
        if (data.success && data.task) {
          setTasks([...tasks, data.task]);
        }
      }
    } catch (err) {
      console.error("Error saving task:", err);
    }

    setIsModalOpen(false);
  };

  const handleDeleteTask = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this task?")) return;
    try {
      const res = await fetch(`/api/pmg/scrum-tasks/${id}`, { credentials: "same-origin", method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setTasks((prev) => prev.filter((t) => t.id !== id));
      }
    } catch (err) {
      console.error("Error deleting task:", err);
    }
  };

  const moveTaskStatus = async (id: string, newStatus: "TO DO" | "DOING" | "DONE") => {
    if (newStatus === "DOING") {
      const task = tasks.find((t) => t.id === id);
      if (task && (task.assignedTo === "Unassigned" || !task.assignedTo.trim())) {
        alert("Please assign a person to this task before starting it!");
        return;
      }
    }
    try {
      const res = await fetch(`/api/pmg/scrum-tasks/${id}`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus, movedBy: `${department} HOD` }),
      });
      const data = await res.json();
      if (data.success) {
        setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: newStatus } : t)));
      }
    } catch (err) {
      console.error("Error moving task:", err);
    }
  };

  // Helper: Get deliverable status by deliverableId
  const getDeliverableStatus = (deliverableId?: string) => {
    if (!deliverableId) return null;
    const d = allDeliverables.find((item) => item.id === deliverableId);
    return d ? d.status : null;
  };

  // Approve Deliverable Handler
  const handleApproveDeliverable = async (deliverableId: string) => {
    try {
      const res = await fetch(`/api/pmg/deliverables/${deliverableId}`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Approved" }),
      });
      const data = await res.json();
      if (data.success) {
        alert("Drawing approved successfully! Counter updated.");
        fetchData();
      }
    } catch (err) {
      console.error("Error approving deliverable:", err);
    }
  };

  // Open Revision Modal Handler
  const handleOpenRevisionModal = (task: ScrumTask, deliverable: DeliverableItem) => {
    setRevisingTask(task);
    setRevisingDeliverable(deliverable);
    
    // Auto-calculate next revision code
    const parts = deliverable.drawingNo.split("-");
    const currentRev = parts[parts.length - 1] || "R0";
    const revs = ["R0", "R1", "R2", "R3", "R4", "R5"];
    const idx = revs.indexOf(currentRev);
    const nextRev = (idx !== -1 && idx < revs.length - 1) ? revs[idx + 1] : "R1";
    
    setNewRevision(nextRev);
    setNewDeadline(deliverable.deadline || "");
    setIsRevisionModalOpen(true);
  };

  // Save Revision / Reschedule Handler
  const handleSaveRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingTask || !revisingDeliverable || !newDeadline) return;

    try {
      // 1. Compose new drawing number with new revision code
      const parts = revisingDeliverable.drawingNo.split("-");
      if (parts.length >= 7) {
        parts[parts.length - 1] = newRevision;
      }
      const newDrawingNo = parts.join("-");
      const newTaskText = `${newDrawingNo}: ${revisingDeliverable.description}`;

      // 2. Update Deliverable Status, Deadline & Drawing No
      const delivRes = await fetch(`/api/pmg/deliverables/${revisingDeliverable.id}`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Pending",
          deadline: newDeadline,
          drawingNo: newDrawingNo,
        }),
      });

      // 3. Move Scrum Task back to TO DO & Update due date and task description
      const taskRes = await fetch(`/api/pmg/scrum-tasks/${revisingTask.id}`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "TO DO",
          dueDate: newDeadline,
          task: newTaskText,
          movedBy: `${department} HOD`,
        }),
      });

      const delivData = await delivRes.json();
      const taskData = await taskRes.json();

      if (delivData.success && taskData.success) {
        alert("Drawing successfully revised and task rescheduled back to TO DO!");
        setIsRevisionModalOpen(false);
        setRevisingTask(null);
        setRevisingDeliverable(null);
        fetchData();
      }
    } catch (err) {
      console.error("Error revising deliverable:", err);
    }
  };

  // Theme Styles
  const themeStyles = {
    purple: { bgHeader: "bg-purple-900", badge: "bg-purple-100 text-purple-900", btn: "bg-purple-700 hover:bg-purple-800", icon: "text-purple-600", border: "border-purple-200" },
    blue: { bgHeader: "bg-primary", badge: "bg-blue-100 text-blue-900", btn: "bg-primary hover:bg-primary/90", icon: "text-primary", border: "border-blue-200" },
    indigo: { bgHeader: "bg-indigo-900", badge: "bg-indigo-100 text-indigo-900", btn: "bg-indigo-700 hover:bg-indigo-800", icon: "text-indigo-600", border: "border-indigo-200" },
    amber: { bgHeader: "bg-amber-900", badge: "bg-amber-100 text-amber-900", btn: "bg-amber-700 hover:bg-amber-800", icon: "text-amber-600", border: "border-amber-200" },
    teal: { bgHeader: "bg-teal-900", badge: "bg-teal-100 text-teal-900", btn: "bg-teal-700 hover:bg-teal-800", icon: "text-teal-600", border: "border-teal-200" },
  }[themeColor];

  // KPIs
  const targetsCount = weeklyDeliverables.length;
  const inProgressCount = tasks.filter((t) => t.status === "DOING").length;
  const completedCount = tasks.filter((t) => t.status === "DONE").length;

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm p-6 space-y-6">
      
      {/* Header & KPI Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
            <Kanban className={`w-5 h-5 ${themeStyles.icon}`} />
            {department} Scrum Board
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Manage your department's weekly tasks, deliverables, and sprint progress.
          </p>
        </div>
        
        <div className="flex gap-3">
          <div className="bg-muted border border-border rounded-lg px-4 py-2 flex flex-col items-center justify-center min-w-[100px]">
            <span className="text-xl font-black text-foreground">{targetsCount}</span>
            <span className="text-caption font-bold text-muted-foreground uppercase tracking-wider">This Week</span>
          </div>
          <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-2 flex flex-col items-center justify-center min-w-[100px]">
            <span className="text-xl font-black text-blue-700">{inProgressCount}</span>
            <span className="text-caption font-bold text-blue-600 uppercase tracking-wider">In Progress</span>
          </div>
          <div className="bg-emerald-50 border border-emerald-100 rounded-lg px-4 py-2 flex flex-col items-center justify-center min-w-[100px]">
            <span className="text-xl font-black text-emerald-700">{completedCount}</span>
            <span className="text-caption font-bold text-emerald-600 uppercase tracking-wider">Completed</span>
          </div>
        </div>
      </div>

      {/* This Week's Deadlines Reference Panel */}
      <div className={`bg-muted rounded-xl border ${themeStyles.border} overflow-hidden`}>
        <div className={`px-4 py-2.5 ${themeStyles.bgHeader} text-primary-foreground flex items-center gap-2`}>
          <Calendar className="w-4 h-4 text-yellow-300" />
          <h3 className="text-xs font-bold uppercase tracking-wider">This Week's Target Deliverables (Reference Only)</h3>
        </div>
        <div className="p-3">
          {weeklyDeliverables.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {weeklyDeliverables.map((d) => (
                <div key={d.id} className="bg-card p-3 rounded-lg border border-border shadow-sm flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-foreground">{d.drawingNo}</span>
                    <span className="text-caption px-2 py-0.5 bg-muted rounded text-muted-foreground font-bold">{d.projectId}</span>
                  </div>
                  <p className="text-xs font-medium text-foreground line-clamp-2">{d.description}</p>
                  <div className="flex items-center justify-between mt-1 pt-2 border-t border-border text-caption">
                    <span className="font-semibold text-rose-600 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {d.deadline || "TBD"}
                    </span>
                    <span className="font-bold text-muted-foreground">{d.status}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground font-medium py-2 px-1">No deliverables scheduled with deadlines this week.</p>
          )}
        </div>
      </div>

      {/* Kanban Board Header & Controls */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-black text-foreground uppercase">Weekly Sprint Board</h3>
        <button
          onClick={openAddModal}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 text-primary-foreground text-xs font-bold rounded-xl shadow-sm transition-all ${themeStyles.btn}`}
        >
          <Plus className="w-4 h-4" />
          <span>Add Task</span>
        </button>
      </div>

      {/* 3-Column Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* TO DO Column */}
        <div className="bg-muted/80 border border-border rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <span className="text-xs font-black text-foreground uppercase tracking-wider flex items-center gap-2">
              <ListTodo className="w-4 h-4 text-muted-foreground" /> TO DO
            </span>
            <span className="bg-secondary text-foreground text-caption font-bold px-2.5 py-0.5 rounded-full">
              {tasks.filter((t) => t.status === "TO DO").length}
            </span>
          </div>

          {tasks.filter((t) => t.status === "TO DO").map((t) => (
            <div key={t.id} className="bg-card p-4 rounded-xl border border-border shadow-sm hover:shadow-md transition-all space-y-2.5">
              <div className="flex items-center justify-between text-caption">
                <span className={`font-mono font-bold ${themeStyles.icon}`}>{t.projectName} ({t.projectId})</span>
                <span className={`px-2 py-0.5 rounded font-semibold ${themeStyles.badge}`}>{t.department}</span>
              </div>
              <p className="text-xs font-semibold text-foreground leading-snug">{t.task}</p>

              <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                <span>👤 {t.assignedTo}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => openEditModal(t)} className="text-muted-foreground/70 hover:text-blue-600 p-0.5">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDeleteTask(t.id)} className="text-muted-foreground/70 hover:text-rose-600 p-0.5">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveTaskStatus(t.id, "DOING")}
                    className="px-2 py-0.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded font-bold flex items-center gap-1 text-caption"
                  >
                    Start <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* DOING Column */}
        <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-blue-200">
            <span className="text-xs font-black text-blue-900 uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" /> DOING
            </span>
            <span className="bg-blue-200 text-blue-900 text-caption font-bold px-2.5 py-0.5 rounded-full">
              {tasks.filter((t) => t.status === "DOING").length}
            </span>
          </div>

          {tasks.filter((t) => t.status === "DOING").map((t) => (
            <div key={t.id} className="bg-card p-4 rounded-xl border border-blue-200 shadow-sm hover:shadow-md transition-all space-y-2.5">
              <div className="flex items-center justify-between text-caption">
                <span className={`font-mono font-bold ${themeStyles.icon}`}>{t.projectName} ({t.projectId})</span>
                <span className={`px-2 py-0.5 rounded font-semibold ${themeStyles.badge}`}>{t.department}</span>
              </div>
              <p className="text-xs font-semibold text-foreground leading-snug">{t.task}</p>

              <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                <span>👤 {t.assignedTo}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => moveTaskStatus(t.id, "TO DO")} className="text-muted-foreground/70 hover:text-foreground p-0.5" title="Move back to TO DO">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => openEditModal(t)} className="text-muted-foreground/70 hover:text-blue-600 p-0.5">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDeleteTask(t.id)} className="text-muted-foreground/70 hover:text-rose-600 p-0.5">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveTaskStatus(t.id, "DONE")}
                    className="px-2 py-0.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded font-bold flex items-center gap-1 text-caption"
                  >
                    Complete <CheckCircle2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* DONE Column */}
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
            <span className="text-xs font-black text-emerald-900 uppercase tracking-wider flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> DONE
            </span>
            <span className="bg-emerald-200 text-emerald-900 text-caption font-bold px-2.5 py-0.5 rounded-full">
              {tasks.filter((t) => t.status === "DONE").length}
            </span>
          </div>

          {tasks.filter((t) => t.status === "DONE").map((t) => {
            const deliverable = allDeliverables.find(d => d.id === t.deliverableId);
            const dwgStatus = deliverable?.status || null;
            const isApproved = dwgStatus === "Approved";
            
            return (
              <div key={t.id} className="bg-card p-4 rounded-xl border border-emerald-200 shadow-sm space-y-2.5 opacity-90">
                <div className="flex items-center justify-between text-caption">
                  <span className={`font-mono font-bold ${themeStyles.icon}`}>{t.projectName} ({t.projectId})</span>
                  <span className={`px-2 py-0.5 rounded font-semibold ${themeStyles.badge}`}>{t.department}</span>
                </div>
                <p className="text-xs font-semibold text-foreground leading-snug">{t.task}</p>

                <div className="flex flex-col gap-2 pt-2 border-t border-border">
                  <div className="flex items-center justify-between text-caption text-emerald-700 font-medium">
                    <span>👤 {t.assignedTo}</span>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => moveTaskStatus(t.id, "DOING")} className="text-muted-foreground/70 hover:text-blue-600 p-0.5" title="Reopen task to DOING">
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => openEditModal(t)} className="text-muted-foreground/70 hover:text-blue-600 p-0.5">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDeleteTask(t.id)} className="text-muted-foreground/70 hover:text-rose-600 p-0.5">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Approve / Revise Actions when task is DONE */}
                  {t.deliverableId && deliverable ? (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-border">
                      {isApproved ? (
                        <div className="w-full flex items-center justify-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-caption font-bold">
                          <Check className="w-3.5 h-3.5" />
                          <span>Approved & Completed</span>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => handleApproveDeliverable(t.deliverableId!)}
                            className="flex-1 flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-primary-foreground rounded-lg text-caption font-bold transition-all cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            onClick={() => handleOpenRevisionModal(t, deliverable)}
                            className="flex-1 flex items-center justify-center gap-1 px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-primary-foreground rounded-lg text-caption font-bold transition-all cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 animate-spin-slow" />
                            <span>Revise</span>
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="w-full text-center py-1 text-caption text-muted-foreground/70 italic">
                      No linked baseline deliverable
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

      </div>

      {/* Modal for Add / Edit Task */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className={`${themeStyles.bgHeader} text-primary-foreground p-5 flex items-center justify-between`}>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Kanban className="w-5 h-5 text-yellow-300" />
                <span>{editingTask ? `Edit Task` : `Add New Scrum Task`}</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-primary-foreground/80 hover:text-primary-foreground hover:bg-card/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Task Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                  placeholder="Describe the task..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Project <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedProject}
                  onChange={(e) => setSelectedProject(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Select a Project...</option>
                  {projects.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.projectName} ({p.projectId})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Assigned To <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    placeholder="E.g. John D."
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="TO DO">TO DO</option>
                  <option value="DOING">DOING</option>
                  <option value="DONE">DONE</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 ${themeStyles.btn}`}
                >
                  <Save className="w-4 h-4" />
                  <span>{editingTask ? "Update Task" : "Save Task"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ── REVISION / RESCHEDULE MODAL ── */}
      {isRevisionModalOpen && revisingDeliverable && revisingTask && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className={`${themeStyles.bgHeader} text-primary-foreground p-5 flex items-center justify-between`}>
              <h3 className="text-base font-bold flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-yellow-300" />
                <span>Revise Drawing & Reschedule</span>
              </h3>
              <button
                onClick={() => setIsRevisionModalOpen(false)}
                className="p-1 text-primary-foreground/80 hover:text-primary-foreground hover:bg-card/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRevision} className="p-6 space-y-4">
              <div>
                <label className="block text-caption font-bold text-muted-foreground uppercase tracking-wider mb-1">
                  Current Drawing No
                </label>
                <div className="font-mono bg-muted border border-border text-foreground rounded-xl px-3.5 py-2.5 text-xs font-bold shadow-inner">
                  {revisingDeliverable.drawingNo}
                </div>
              </div>

              <div>
                <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                  New Revision Code <span className="text-rose-500">*</span>
                </label>
                <select
                  value={newRevision}
                  onChange={(e) => setNewRevision(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {REVISION_CODES.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} — {r.description}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                  New Target Deadline <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="bg-amber-50 rounded-xl p-3.5 border border-amber-250">
                <p className="text-caption text-amber-800 leading-normal font-medium">
                  <strong>Workflow Action:</strong> Saving this will update the drawing's suffix code, reset its status to <strong>Pending</strong>, and move this Scrum task back to the <strong>TO DO</strong> column with the new deadline.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsRevisionModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 ${themeStyles.btn}`}
                >
                  <Save className="w-4 h-4" />
                  <span>Update & Reschedule</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
