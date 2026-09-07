import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";
import { tasksApi, Task } from "../../services/tasksApi";
import { initials, hashColor } from "../tasks/taskMeta";
import { Mail, Phone, Briefcase, Activity, CheckCircle, Clock, Pencil } from "lucide-react";

const STATUS_VARIANT: Record<string, "success" | "warning" | "secondary"> = {
  ACTIVE: "success", ON_LEAVE: "warning", EXITED: "secondary",
};

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="rounded-card border border-border bg-card px-3 py-2">
      <p className="text-overline text-muted-foreground">{label}</p>
      <p className="text-body font-medium text-foreground mt-0.5">{value || <span className="text-muted-foreground/50">-</span>}</p>
    </div>
  );
}

export function EmployeeProfileDrawer({
  empNo,
  onClose,
  directory = {},
}: {
  empNo: string | null;
  onClose: () => void;
  /** EMPNO -> name, so the reporting manager reads as a name. */
  directory?: Record<string, string>;
}) {
  const [employee, setEmployee] = useState<HrmsEmployee | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!empNo) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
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

  const completedTasks = tasks.filter((t) => t.status === "COMPLETE").length;
  const inProgressTasks = tasks.filter((t) => t.status === "IN_PROGRESS").length;
  const defaultWidth = typeof window !== "undefined" ? Math.round(window.innerWidth * 0.5) : 720;
  const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString() : null);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        resizable
        resizeKey="globalerp.employeeProfile.width"
        defaultWidth={defaultWidth}
        minWidth={420}
        className="flex flex-col p-0 gap-0"
      >
        <DialogHeader className="border-b border-border px-5 py-3.5 shrink-0 space-y-0 flex-row items-center justify-between">
          <DialogTitle className="text-section">Employee Profile</DialogTitle>
          {employee && (
            <Link
              to={`/hrms/employees/${encodeURIComponent(employee.EMPNO)}/edit`}
              className="inline-flex items-center gap-1.5 rounded-field border border-border px-2.5 py-1 text-caption text-foreground hover:bg-muted"
            >
              <Pencil className="w-3.5 h-3.5" /> Full editor
            </Link>
          )}
        </DialogHeader>

        {loading ? (
          <div className="p-6 text-body text-muted-foreground">Loading profile...</div>
        ) : employee ? (
          <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-6">
            <div className="flex items-center gap-4">
              <div className={`h-16 w-16 rounded-full flex items-center justify-center text-2xl font-bold shadow-flat ${hashColor(employee.name)}`}>
                {initials(employee.name)}
              </div>
              <div className="min-w-0">
                <h2 className="text-page-title font-bold text-foreground truncate">{employee.name}</h2>
                <p className="text-body text-muted-foreground mt-0.5 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 shrink-0" />
                  <span className="truncate">{employee.designation || "Employee"} · {employee.department || "General"}</span>
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="font-mono text-caption text-muted-foreground">{employee.EMPNO}</span>
                  <Badge variant={STATUS_VARIANT[employee.status || "ACTIVE"] ?? "secondary"}>{employee.status || "ACTIVE"}</Badge>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-3 p-3 rounded-card border border-border bg-card">
                <Mail className="w-5 h-5 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-overline text-muted-foreground">Email</p>
                  <p className="text-body font-medium truncate">{employee.presentEmail || "Not provided"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-card border border-border bg-card">
                <Phone className="w-5 h-5 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-overline text-muted-foreground">Phone</p>
                  <p className="text-body font-medium truncate">{employee.presentMobile || "Not provided"}</p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-overline text-muted-foreground mb-2">Employment &amp; identity</h3>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Employment type" value={employee.employmentType} />
                <Field label="Date of joining" value={fmtDate(employee.dateOfJoining)} />
                <Field label="Reporting manager" value={employee.reportingManagerId ? (directory[employee.reportingManagerId] ?? employee.reportingManagerId) : null} />
                <Field label="Gender" value={employee.gender} />
                <Field label="PAN" value={employee.panNo} />
                <Field label="Aadhaar" value={employee.aadhaar} />
              </div>
            </div>

            <div>
              <h3 className="text-overline text-muted-foreground mb-2">Work overview</h3>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-card border border-border bg-card flex flex-col items-center">
                  <Activity className="w-5 h-5 text-primary mb-1.5" />
                  <span className="text-metric font-bold">{tasks.length}</span>
                  <span className="text-caption text-muted-foreground">Total tasks</span>
                </div>
                <div className="p-3 rounded-card border border-border bg-card flex flex-col items-center">
                  <Clock className="w-5 h-5 text-warn mb-1.5" />
                  <span className="text-metric font-bold">{inProgressTasks}</span>
                  <span className="text-caption text-muted-foreground">In progress</span>
                </div>
                <div className="p-3 rounded-card border border-border bg-card flex flex-col items-center">
                  <CheckCircle className="w-5 h-5 text-good mb-1.5" />
                  <span className="text-metric font-bold">{completedTasks}</span>
                  <span className="text-caption text-muted-foreground">Completed</span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-overline text-muted-foreground mb-2">Current tasks</h3>
              {tasks.filter((t) => t.status !== "COMPLETE").length > 0 ? (
                <div className="space-y-2">
                  {tasks.filter((t) => t.status !== "COMPLETE").map((task) => (
                    <div key={task.id} className="p-3 border border-border rounded-field bg-card flex justify-between items-center gap-3">
                      <div className="min-w-0">
                        <p className="text-body font-medium truncate">{task.title}</p>
                        <p className="text-caption text-muted-foreground">{task.projectId || "No project"}</p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 text-overline rounded-pill bg-muted text-muted-foreground">
                        {task.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-body text-muted-foreground">No active tasks right now.</p>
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
