import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";
import { tasksApi, Task } from "../../services/tasksApi";
import { initials, hashColor } from "../tasks/taskMeta";
import { Mail, Phone, Briefcase, Activity, CheckCircle, Clock } from "lucide-react";

export function EmployeeProfileDrawer({
  empNo,
  onClose,
}: {
  empNo: string | null;
  onClose: () => void;
}) {
  const [employee, setEmployee] = useState<HrmsEmployee | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!empNo) return;
    let alive = true;
    Promise.all([
      hrmsApi.getEmployee(empNo).catch(() => null),
      tasksApi.list().catch(() => ({ success: false, tasks: [] as Task[] })),
    ]).then(([empRes, tasksRes]) => {
      if (!alive) return;
      setEmployee(empRes);
      setTasks((tasksRes?.tasks ?? []).filter((t: Task) => t.assignees.some((a) => a.employeeId === empNo)));
      setLoading(false);
    });
    return () => { alive = false; };
  }, [empNo]);

  if (!empNo) return null;

  const completedTasks = tasks.filter(t => t.status === "COMPLETE").length;
  const inProgressTasks = tasks.filter(t => t.status === "IN_PROGRESS").length;
  const defaultWidth = typeof window !== "undefined" ? Math.round(window.innerWidth * 0.58) : 720;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        resizable
        resizeKey="globalerp.employeeProfile.width"
        defaultWidth={defaultWidth}
        minWidth={420}
        className="flex flex-col p-0 gap-0"
      >
        <DialogHeader className="border-b border-border px-5 py-3.5 shrink-0 space-y-0">
          <DialogTitle className="text-section">Employee Profile</DialogTitle>
        </DialogHeader>
        {loading ? (
        <div className="p-6 text-body text-muted-foreground">Loading profile...</div>
      ) : employee ? (
        <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-8">
          {/* Header section */}
          <div className="flex items-center gap-5">
            <div className={`h-20 w-20 rounded-full flex items-center justify-center text-3xl font-bold text-white shadow-sm ${hashColor(employee.name)}`}>
              {initials(employee.name)}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-foreground">{employee.name}</h2>
              <p className="text-body text-muted-foreground mt-1 flex items-center gap-2">
                <Briefcase className="w-4 h-4" />
                {employee.designation || "Employee"} • {employee.department || "General"}
              </p>
            </div>
          </div>

          {/* Contact Details */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-3 p-3 rounded-card border border-border bg-card">
              <Mail className="w-5 h-5 text-muted-foreground" />
              <div>
                <p className="text-caption text-muted-foreground">Email</p>
                <p className="text-body font-medium">{employee.presentEmail || "Not provided"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-card border border-border bg-card">
              <Phone className="w-5 h-5 text-muted-foreground" />
              <div>
                <p className="text-caption text-muted-foreground">Phone</p>
                <p className="text-body font-medium">{employee.presentMobile || "Not provided"}</p>
              </div>
            </div>
          </div>

          {/* Stats Overview */}
          <div>
            <h3 className="text-label font-semibold mb-3">Work Overview</h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 rounded-card border border-border bg-card flex flex-col items-center justify-center">
                <Activity className="w-6 h-6 text-blue-500 mb-2" />
                <span className="text-2xl font-bold">{tasks.length}</span>
                <span className="text-caption text-muted-foreground">Total Tasks</span>
              </div>
              <div className="p-4 rounded-card border border-border bg-card flex flex-col items-center justify-center">
                <Clock className="w-6 h-6 text-amber-500 mb-2" />
                <span className="text-2xl font-bold">{inProgressTasks}</span>
                <span className="text-caption text-muted-foreground">In Progress</span>
              </div>
              <div className="p-4 rounded-card border border-border bg-card flex flex-col items-center justify-center">
                <CheckCircle className="w-6 h-6 text-green-500 mb-2" />
                <span className="text-2xl font-bold">{completedTasks}</span>
                <span className="text-caption text-muted-foreground">Completed</span>
              </div>
            </div>
          </div>

          {/* Active Tasks List */}
          <div>
            <h3 className="text-label font-semibold mb-3">Current Tasks</h3>
            {tasks.length > 0 ? (
              <div className="space-y-2">
                {tasks.filter(t => t.status !== "COMPLETE").map(task => (
                  <div key={task.id} className="p-3 border border-border rounded-field bg-card flex justify-between items-center">
                    <div>
                      <p className="text-body font-medium">{task.title}</p>
                      <p className="text-caption text-muted-foreground">{task.projectId || "No Project"}</p>
                    </div>
                    <span className="px-2 py-1 text-xs font-semibold rounded-full bg-muted">
                      {task.status.replace("_", " ")}
                    </span>
                  </div>
                ))}
                {tasks.filter(t => t.status !== "COMPLETE").length === 0 && (
                  <p className="text-body text-muted-foreground">No active tasks right now.</p>
                )}
              </div>
            ) : (
              <p className="text-body text-muted-foreground">No tasks assigned.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="p-6 text-body text-muted-foreground">Employee not found.</div>
      )}
      </DialogContent>
    </Dialog>
  );
}
