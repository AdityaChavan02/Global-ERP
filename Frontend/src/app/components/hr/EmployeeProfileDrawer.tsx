import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";
import { tasksApi, Task } from "../../services/tasksApi";
import { Avatar } from "../ui/avatar";
import Loader from "../ui/loader";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";

import { Mail, Phone, Briefcase, Activity, CheckCircle, Clock, Pencil } from "lucide-react";
import { request } from "../../services/apiClient";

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

/** Shown only to the person and HR; the server refuses everyone else, and then nothing appears. */
function MedicalPolicy({ empNo }: { empNo: string }) {
  const user = getCurrentUser();
  const hr = worksFor(user, "employees");
  const [data, setData] = useState<{ policy_number: string; insurer: string; valid_till: string } | null | undefined>(undefined);
  const [form, setForm] = useState<{ policyNumber: string; insurer: string; validTill: string } | null>(null);
  const load = () =>
    fetch(`/api/employee/${encodeURIComponent(empNo)}/medical`, { credentials: "same-origin" })
      .then(async (r) => setData(r.ok ? (await r.json()).data : undefined))
      .catch(() => setData(undefined));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [empNo]);
  if (data === undefined) return null;
  const save = async () => {
    await fetch(`/api/employee/${encodeURIComponent(empNo)}/medical`, { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setForm(null);
    load();
  };
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-overline text-muted-foreground">Medical policy</h3>
        {hr && !form && <button type="button" className="text-caption font-semibold text-primary" onClick={() => setForm({ policyNumber: data?.policy_number ?? "", insurer: data?.insurer ?? "", validTill: data?.valid_till ?? "" })}>Edit</button>}
      </div>
      {form ? (
        <div className="space-y-2">
          <Input placeholder="Policy number" value={form.policyNumber} onChange={(e) => setForm({ ...form, policyNumber: e.target.value })} />
          <Input placeholder="Insurer" value={form.insurer} onChange={(e) => setForm({ ...form, insurer: e.target.value })} />
          <Input type="date" aria-label="Valid till" value={form.validTill} onChange={(e) => setForm({ ...form, validTill: e.target.value })} />
          <div className="flex gap-2"><Button size="sm" onClick={save}>Save</Button><Button size="sm" variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Policy number" value={data?.policy_number} />
          <Field label="Insurer" value={data?.insurer} />
          <Field label="Valid till" value={data?.valid_till} />
        </div>
      )}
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
  const [training, setTraining] = useState<{ data: any[]; completed: number; hours: number } | null>(null);

  useEffect(() => {
    if (!empNo) return;
    let alive = true;
    setTraining(null);
    // Only HR and senior management are allowed; anyone else gets a refusal and the section stays hidden.
    request<{ success: boolean; data: any[]; completed: number; hours: number }>(`/hr-reports/training-of/${encodeURIComponent(empNo)}`)
      .then((r) => { if (alive && r.success) setTraining({ data: r.data, completed: r.completed, hours: r.hours }); })
      .catch(() => undefined);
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
        resizeKey="global-erp.employeeProfile.width"
        defaultWidth={defaultWidth}
        minWidth={420}
        className="flex flex-col p-0 gap-0"
      >
        <DialogHeader className="border-b border-border px-5 py-3.5 shrink-0 space-y-0 flex-row items-center justify-between">
          <DialogTitle className="text-section">Employee Profile</DialogTitle>

        </DialogHeader>

        {loading ? (
          <Loader />

        ) : employee ? (
          <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-6">
            <div className="flex items-center gap-4">
              <Avatar name={employee.name} photo={employee.photoDataUrl} size={64} className="shadow-flat" />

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
                <Field label="Date of birth" value={fmtDate((employee as any).dateOfBirth)} />
                <Field label="Blood group" value={(employee as any).bloodGroup} />
                {/* Sent by the server only to HR, Finance, senior management and the person. */}
                {!(employee as any).limitedView && <Field label="PAN" value={employee.panNo} />}
                {!(employee as any).limitedView && <Field label="Aadhaar" value={employee.aadhaar} />}
              </div>
            </div>

            <div>
              <h3 className="text-overline text-muted-foreground mb-2">Emergency contact</h3>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Contact person" value={(employee as any).emergencyContactPerson} />
                <Field label="Emergency phone" value={(employee as any).emergencyMobile} />
              </div>
            </div>

            <MedicalPolicy empNo={employee.EMPNO} />

            {training && (
              <div>
                <h3 className="text-overline text-muted-foreground mb-2">Training history</h3>
                {training.data.length === 0 ? (
                  <p className="text-body text-muted-foreground">No training assigned yet.</p>
                ) : (
                  <>
                    <p className="text-caption text-muted-foreground mb-2">{training.completed} completed · {training.hours} hours</p>
                    <div className="space-y-2">
                      {training.data.map((t) => (
                        <div key={t.id} className="p-3 border border-border rounded-field bg-card flex justify-between items-center gap-3">
                          <div className="min-w-0">
                            <p className="text-body font-medium truncate">{t.title}</p>
                            <p className="text-caption text-muted-foreground">
                              {t.startDate || "Date not set"}{t.durationHours ? ` · ${t.durationHours} h` : ""}{t.trainer ? ` · ${t.trainer}` : ""}{t.score != null ? ` · score ${t.score}` : ""}{t.certificateNo ? ` · certificate ${t.certificateNo}` : ""}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 text-overline rounded-pill bg-muted text-muted-foreground">{String(t.status).replace(/_/g, " ")}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 text-body text-muted-foreground">Employee not found.</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
