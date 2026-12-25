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
  Save,
  Check,
  RefreshCw
} from "lucide-react";
import { REVISION_CODES } from "../constants/documentNumberStandard";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Textarea } from "./ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { DatePicker } from "./ui/date-picker";

import { askConfirm } from "./ui/confirm-dialog";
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
    if (!(await askConfirm("Are you sure you want to delete this task?"))) return;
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

  // KPIs
  const targetsCount = weeklyDeliverables.length;
  const inProgressCount = tasks.filter((t) => t.status === "DOING").length;
  const completedCount = tasks.filter((t) => t.status === "DONE").length;

  const taskCardHeader = (t: ScrumTask) => (
    <div className="flex items-center justify-between text-caption">
      <span className="font-mono font-semibold text-primary">{t.projectName} ({t.projectId})</span>
      <Badge variant="secondary">{t.department}</Badge>
    </div>
  );

  return (
    <Card className="p-6 space-y-6">

      {/* Header & KPI Row */}
      <div className="flex flex-col @lg:flex-row @lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-overline text-foreground flex items-center gap-2">
            <Kanban className="w-5 h-5 text-primary" />
            {department} Scrum Board
          </h2>
          <p className="text-caption text-muted-foreground mt-1">
            Manage your department's weekly tasks, deliverables, and sprint progress.
          </p>
        </div>

        <div className="flex gap-3">
          <div className="bg-muted border border-border rounded-card px-4 py-2 flex flex-col items-center justify-center min-w-[100px]">
            <span className="text-metric text-foreground">{targetsCount}</span>
            <span className="text-overline text-muted-foreground">This Week</span>
          </div>
          <div className="bg-primary/5 border border-primary/20 rounded-card px-4 py-2 flex flex-col items-center justify-center min-w-[100px]">
            <span className="text-metric text-primary">{inProgressCount}</span>
            <span className="text-overline text-primary">In Progress</span>
          </div>
          <div className="bg-good-soft border border-good/20 rounded-card px-4 py-2 flex flex-col items-center justify-center min-w-[100px]">
            <span className="text-metric text-good">{completedCount}</span>
            <span className="text-overline text-good">Completed</span>
          </div>
        </div>
      </div>

      {/* This Week's Deadlines Reference Panel */}
      <div className="bg-muted rounded-card border border-border overflow-hidden">
        <div className="px-4 py-2.5 bg-primary text-primary-foreground flex items-center gap-2">
          <Calendar className="w-4 h-4" />
          <h3 className="text-overline">This Week's Target Deliverables (Reference Only)</h3>
        </div>
        <div className="p-3">
          {weeklyDeliverables.length > 0 ? (
            <div className="grid grid-cols-1 @lg:grid-cols-2 @3xl:grid-cols-3 gap-3">
              {weeklyDeliverables.map((d) => (
                <div key={d.id} className="bg-card p-3 rounded-card border border-border shadow-flat flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-caption font-semibold text-foreground">{d.drawingNo}</span>
                    <span className="text-caption px-2 py-0.5 bg-muted rounded-field text-muted-foreground font-semibold">{d.projectId}</span>
                  </div>
                  <p className="text-caption font-medium text-foreground line-clamp-2">{d.description}</p>
                  <div className="flex items-center justify-between mt-1 pt-2 border-t border-border text-caption">
                    <span className="font-semibold text-crit flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {d.deadline || "TBD"}
                    </span>
                    <span className="font-semibold text-muted-foreground">{d.status}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-caption text-muted-foreground font-medium py-2 px-1">No deliverables scheduled with deadlines this week.</p>
          )}
        </div>
      </div>

      {/* Kanban Board Header & Controls */}
      <div className="flex items-center justify-between">
        <h3 className="text-section text-foreground">Weekly Sprint Board</h3>
        <Button onClick={openAddModal}>
          <Plus className="w-4 h-4" /> Add Task
        </Button>
      </div>

      {/* 3-Column Kanban Board */}
      <div className="grid grid-cols-1 @lg:grid-cols-3 gap-6">

        {/* TO DO Column */}
        <div className="bg-muted/80 border border-border rounded-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <span className="text-overline text-foreground flex items-center gap-2">
              <ListTodo className="w-4 h-4 text-muted-foreground" /> TO DO
            </span>
            <span className="bg-secondary text-foreground text-caption font-semibold px-2.5 py-0.5 rounded-pill">
              {tasks.filter((t) => t.status === "TO DO").length}
            </span>
          </div>

          {tasks.filter((t) => t.status === "TO DO").map((t) => (
            <div key={t.id} className="bg-card p-4 rounded-card border border-border shadow-flat hover:shadow-raised transition-all space-y-2.5">
              {taskCardHeader(t)}
              <p className="text-caption font-semibold text-foreground leading-snug">{t.task}</p>

              <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                <span>{t.assignedTo}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => openEditModal(t)} className="text-muted-foreground/70 hover:text-primary p-0.5">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDeleteTask(t.id)} className="text-muted-foreground/70 hover:text-crit p-0.5">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveTaskStatus(t.id, "DOING")}
                    className="px-2 py-0.5 bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 rounded-field font-semibold flex items-center gap-1 text-caption"
                  >
                    Start <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* DOING Column */}
        <div className="bg-primary/5 border border-primary/20 rounded-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-primary/20">
            <span className="text-overline text-primary flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" /> DOING
            </span>
            <span className="bg-primary/20 text-primary text-caption font-semibold px-2.5 py-0.5 rounded-pill">
              {tasks.filter((t) => t.status === "DOING").length}
            </span>
          </div>

          {tasks.filter((t) => t.status === "DOING").map((t) => (
            <div key={t.id} className="bg-card p-4 rounded-card border border-primary/20 shadow-flat hover:shadow-raised transition-all space-y-2.5">
              {taskCardHeader(t)}
              <p className="text-caption font-semibold text-foreground leading-snug">{t.task}</p>

              <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                <span>{t.assignedTo}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => moveTaskStatus(t.id, "TO DO")} className="text-muted-foreground/70 hover:text-foreground p-0.5" title="Move back to TO DO">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => openEditModal(t)} className="text-muted-foreground/70 hover:text-primary p-0.5">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDeleteTask(t.id)} className="text-muted-foreground/70 hover:text-crit p-0.5">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => moveTaskStatus(t.id, "DONE")}
                    className="px-2 py-0.5 bg-good-soft text-good hover:bg-good/20 border border-good/20 rounded-field font-semibold flex items-center gap-1 text-caption"
                  >
                    Complete <CheckCircle2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* DONE Column */}
        <div className="bg-good-soft border border-good/20 rounded-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-good/20">
            <span className="text-overline text-good flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-good" /> DONE
            </span>
            <span className="bg-good/20 text-good text-caption font-semibold px-2.5 py-0.5 rounded-pill">
              {tasks.filter((t) => t.status === "DONE").length}
            </span>
          </div>

          {tasks.filter((t) => t.status === "DONE").map((t) => {
            const deliverable = allDeliverables.find(d => d.id === t.deliverableId);
            const dwgStatus = deliverable?.status || null;
            const isApproved = dwgStatus === "Approved";

            return (
              <div key={t.id} className="bg-card p-4 rounded-card border border-good/20 shadow-flat space-y-2.5 opacity-90">
                {taskCardHeader(t)}
                <p className="text-caption font-semibold text-foreground leading-snug">{t.task}</p>

                <div className="flex flex-col gap-2 pt-2 border-t border-border">
                  <div className="flex items-center justify-between text-caption text-good font-medium">
                    <span>{t.assignedTo}</span>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => moveTaskStatus(t.id, "DOING")} className="text-muted-foreground/70 hover:text-primary p-0.5" title="Reopen task to DOING">
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => openEditModal(t)} className="text-muted-foreground/70 hover:text-primary p-0.5">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDeleteTask(t.id)} className="text-muted-foreground/70 hover:text-crit p-0.5">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Approve / Revise Actions when task is DONE */}
                  {t.deliverableId && deliverable ? (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-border">
                      {isApproved ? (
                        <div className="w-full flex items-center justify-center gap-1 px-3 py-1.5 bg-good-soft text-good rounded-field text-caption font-semibold">
                          <Check className="w-3.5 h-3.5" />
                          <span>Approved &amp; Completed</span>
                        </div>
                      ) : (
                        <>
                          <Button size="sm" className="flex-1" onClick={() => handleApproveDeliverable(t.deliverableId!)}>
                            <Check className="w-3.5 h-3.5" /> Approve
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1 border-warn/40 text-warn hover:bg-warn-soft" onClick={() => handleOpenRevisionModal(t, deliverable)}>
                            <RefreshCw className="w-3 h-3" /> Revise
                          </Button>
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
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Kanban className="w-5 h-5 text-primary" />
              <span>{editingTask ? `Edit Task` : `Add New Scrum Task`}</span>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveTask} className="space-y-4">
            <div className="space-y-1">
              <Label>Task Description <span className="text-crit">*</span></Label>
              <Textarea
                required
                rows={3}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                className="resize-none"
                placeholder="Describe the task..."
              />
            </div>

            <div className="space-y-1">
              <Label>Project <span className="text-crit">*</span></Label>
              <Select value={selectedProject} onValueChange={setSelectedProject}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select a Project..." /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.projectId} value={p.projectId}>{p.projectName} ({p.projectId})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Assigned To <span className="text-crit">*</span></Label>
                <Input
                  type="text"
                  required
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  placeholder="E.g. John D."
                />
              </div>
              <div className="space-y-1">
                <Label>Due Date</Label>
                <DatePicker
                  value={dueDate || null}
                  onChange={(v) => setDueDate(v ?? "")}
                  className="w-full"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "TO DO" | "DOING" | "DONE")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="TO DO">TO DO</SelectItem>
                  <SelectItem value="DOING">DOING</SelectItem>
                  <SelectItem value="DONE">DONE</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Save className="w-4 h-4" />
                <span>{editingTask ? "Update Task" : "Save Task"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* REVISION / RESCHEDULE MODAL */}
      <Dialog open={isRevisionModalOpen} onOpenChange={setIsRevisionModalOpen}>
        <DialogContent className="max-w-md">
          {revisingDeliverable && revisingTask && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <RotateCcw className="w-5 h-5 text-primary" />
                  <span>Revise Drawing &amp; Reschedule</span>
                </DialogTitle>
              </DialogHeader>

              <form onSubmit={handleSaveRevision} className="space-y-4">
                <div className="space-y-1">
                  <Label>Current Drawing No</Label>
                  <div className="font-mono bg-muted border border-border text-foreground rounded-field px-3.5 py-2.5 text-caption font-semibold">
                    {revisingDeliverable.drawingNo}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>New Revision Code <span className="text-crit">*</span></Label>
                  <Select value={newRevision} onValueChange={setNewRevision}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {REVISION_CODES.map((r) => (
                        <SelectItem key={r.code} value={r.code}>{r.code} - {r.description}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>New Target Deadline <span className="text-crit">*</span></Label>
                  <DatePicker
                    value={newDeadline || null}
                    onChange={(v) => setNewDeadline(v ?? "")}
                    className="w-full font-mono"
                  />
                </div>

                <div className="bg-warn-soft rounded-card p-3.5 border border-warn/30">
                  <p className="text-caption text-warn leading-normal font-medium">
                    <strong>Workflow Action:</strong> Saving this will update the drawing's suffix code, reset its status to <strong>Pending</strong>, and move this Scrum task back to the <strong>TO DO</strong> column with the new deadline.
                  </p>
                </div>

                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setIsRevisionModalOpen(false)}>Cancel</Button>
                  <Button type="submit">
                    <Save className="w-4 h-4" />
                    <span>Update &amp; Reschedule</span>
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
