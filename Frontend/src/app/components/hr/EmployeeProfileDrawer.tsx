import { Pencil } from "lucide-react";
import { MyAdvanceEmiTab } from "./MyAdvanceEmiTab";
import { MedicalPolicyView, MedicalPolicyEditor } from "./MedicalPolicy";
import { MyDetailsEditor } from "./MyDetailsEditor";
import { EmployeeDocumentsView } from "../hrms/EmployeeDocumentsView";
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

import { Mail, Phone, Briefcase, Building2, CalendarDays, UserRound, Layers } from "lucide-react";
import { request } from "../../services/apiClient";
import { formatDisplayDate } from "../../utils/dateFormat";
import { usePeople, GENDER_LABEL, levelOf } from "../../utils/reportingManager";

const STATUS_VARIANT: Record<string, "success" | "warning" | "secondary"> = {
  ACTIVE: "success", ON_LEAVE: "warning", EXITED: "secondary",
};

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0 py-2.5">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words text-body font-medium text-foreground">{value || <span className="font-normal text-muted-foreground/50">Not added</span>}</p>
    </div>
  );
}

/** One titled card of details. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card">
      <h3 className="border-b border-border px-4 py-2.5 text-section font-semibold text-foreground">{title}</h3>
      <div className="px-4 pb-2">{children}</div>
    </section>
  );
}

/** A block of details; a field the server did not send is not drawn, and a block with nothing in it is left out. */
function Block({ title, items }: { title: string; items: [string, unknown][] }) {
  // Empty fields show as "Not added"; only what the server withheld is left out.
  const shown = items.filter(([, v]) => v !== undefined);
  if (!shown.length) return null;
  return (
    <Section title={title}>
      <div className="grid grid-cols-1 gap-x-6 divide-y divide-border @md:grid-cols-2 @md:divide-y-0">
        {shown.map(([k, v]) => <Field key={k} label={k} value={v === null || v === "" ? null : String(v)} />)}
      </div>
    </Section>
  );
}

const words = (k: string) => k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const tenure = (d?: string | null) => {
  if (!d) return "-";
  const m = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / (30.44 * 864e5)));
  return m < 1 ? "New" : m < 12 ? `${m} mo` : `${Math.floor(m / 12)} yr${m % 12 ? ` ${m % 12} mo` : ""}`;
};
const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("en-GB") : null);

/** Family, education, earlier jobs and the like, as they were filled in on the joining form. */
function Listed({ title, value }: { title: string; value: unknown }) {
  const rows = (Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [])
    .map((r) => (r && typeof r === "object" ? Object.entries(r as Record<string, unknown>).filter(([k, v]) => k !== "id" && (typeof v === "string" || typeof v === "number") && String(v).trim()) : []))
    .filter((r) => r.length);
  if (value === undefined) return null;
  if (!rows.length) return <Section title={title}><p className="py-2.5 text-body text-muted-foreground/50">Not added</p></Section>;
  return (
    <Section title={title}>
      <ul className="divide-y divide-border">
        {rows.map((r, i) => <li key={i} className="grid grid-cols-1 gap-x-6 py-2.5 text-body text-foreground @md:grid-cols-2">{r.map(([k, v]) => <div key={k} className="py-0.5"><span className="text-caption text-muted-foreground">{words(k)}: </span>{String(v)}</div>)}</li>)}
      </ul>
    </Section>
  );
}

export function EmployeeProfileDrawer({

  empNo,
  onClose,
  directory = {},
  fullHeightFromLeft,
}: {
  fullHeightFromLeft?: boolean;
  empNo: string | null;
  onClose: () => void;
  /** EMPNO -> name, so the reporting manager reads as a name. */
  directory?: Record<string, string>;
}) {
  const [employee, setEmployee] = useState<HrmsEmployee | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [advanceTab, setAdvanceTab] = useState(false);
  const [tab, setTab] = useState<"profile" | "advance">(new URLSearchParams(window.location.search).get("tab") === "advance" ? "advance" : "profile");
  const { people } = usePeople(!!empNo);
  const [training, setTraining] = useState<{ data: any[]; completed: number; hours: number } | null>(null);

  useEffect(() => {
    if (!empNo || getCurrentUser()?.employee_id !== empNo) { setAdvanceTab(false); return; }
    hrmsApi.getMyFeatures().then((r) => setAdvanceTab(!!r.data?.advanceTab)).catch(() => setAdvanceTab(false));
  }, [empNo]);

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
  }, [empNo, reload]);

  if (!empNo) return null;

  const isMe = !!empNo && getCurrentUser()?.employee_id === empNo;
  const completedTasks = tasks.filter((t) => t.status === "COMPLETE").length;
  const inProgressTasks = tasks.filter((t) => t.status === "IN_PROGRESS").length;
  const defaultWidth = typeof window !== "undefined" ? Math.round(window.innerWidth * 0.5) : 720;
  const isSenior = !!employee && levelOf((employee as any).grade) !== "JUNIOR";
  const noEmpNo = !!employee && levelOf((employee as any).grade) === "SENIOR";
  const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB") : null);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        resizable
        fullHeightFromLeft={fullHeightFromLeft}
        resizeKey="global-erp.employeeProfile.width"
        defaultWidth={defaultWidth}
        minWidth={420}
        className="flex flex-col p-0 gap-0"
      >
        <DialogHeader className="border-b border-border px-5 py-3.5 shrink-0 space-y-0 flex-row items-center justify-between">
          <DialogTitle className="text-section">Employee Profile</DialogTitle>
          {!editing && !!employee && getCurrentUser()?.employee_id === employee.EMPNO && (
            <Button type="button" size="sm" variant="outline" className="mr-8" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit profile</Button>
          )}
        </DialogHeader>

        {loading ? (
          <Loader />

        ) : employee && editing ? (
          <div className="@container flex-1 overflow-y-auto overscroll-contain bg-muted/40 p-5">
            <MyDetailsEditor employee={employee as any} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); setReload((n) => n + 1); }} />
          </div>
        ) : employee && tab === "advance" && advanceTab && isMe ? (
          <div className="@container flex-1 space-y-4 overflow-y-auto overscroll-contain bg-muted/40 p-5">
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setTab("profile")}>Profile</Button>
              <Button size="sm">Advance</Button>
            </div>
            <MyAdvanceEmiTab />
          </div>
        ) : employee ? (
          <div className="@container flex-1 space-y-4 overflow-y-auto overscroll-contain bg-muted/40 p-5">
            {advanceTab && isMe && (
              <div className="flex gap-2">
                <Button size="sm">Profile</Button>
                <Button size="sm" variant="outline" onClick={() => setTab("advance")}>Advance</Button>
              </div>
            )}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="h-16 bg-primary/10" />
              <div className="-mt-8 flex items-start gap-4 px-5 pb-4">
                <Avatar name={employee.name} photo={employee.photoDataUrl} size={72} className="shrink-0 ring-4 ring-card" />
                <div className="min-w-0 pt-10">
                  <h2 className="truncate text-page-title font-bold text-foreground">{employee.name}</h2>
                  <p className="mt-0.5 truncate text-body text-muted-foreground">{employee.designation || "Employee"} · {employee.department || "General"}</p>
                </div>
                <Badge className="ml-auto mt-10 shrink-0" variant={STATUS_VARIANT[employee.status || "ACTIVE"] ?? "secondary"}>{employee.status || "ACTIVE"}</Badge>
              </div>
              <div className="grid grid-cols-2 divide-x divide-border border-t border-border @md:grid-cols-4">
                {([
                  [UserRound, "Employee no.", noEmpNo ? "None" : employee.EMPNO],
                  [Layers, "Level", (employee as any).grade || "-"],
                  [CalendarDays, "With us", tenure(employee.dateOfJoining)],
                  [Building2, "Works", (employee as any).workMode ? words(String((employee as any).workMode).toLowerCase()) : "-"],
                ] as const).map(([Icon, label, value]) => (
                  <div key={label} className="px-4 py-3">
                    <p className="flex items-center gap-1.5 text-caption text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</p>
                    <p className="mt-0.5 truncate text-body font-semibold text-foreground">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            <Section title="Contact">
              <div className="grid grid-cols-1 gap-x-6 @md:grid-cols-2">
                <Field label="Email" value={employee.presentEmail} />
                <Field label="Phone" value={employee.presentMobile} />
                <Field label="Emergency contact name" value={[(employee as any).emergencyContactPerson, (employee as any).emergencyContactRelation ? `(${(employee as any).emergencyContactRelation})` : ""].filter(Boolean).join(" ") || null} />
                <Field label="Emergency phone" value={(employee as any).emergencyMobile} />
              </div>
            </Section>

            <Section title="Employment">
              <div className="grid grid-cols-1 gap-x-6 @md:grid-cols-2">
                <Field label="Designation" value={employee.designation} />
                <Field label="Department" value={employee.department} />
                <Field label="Employment type" value={employee.employmentType} />
                <Field label="Date of joining" value={fmtDate(employee.dateOfJoining)} />
                <Field label="Reporting manager" value={(() => { const ids: string[] = (employee as any).reportingManagerIds?.length ? (employee as any).reportingManagerIds : employee.reportingManagerId ? [employee.reportingManagerId] : []; const nm = (id: string) => directory[id] ?? people.find((p) => p.empNo === id)?.name ?? "-"; return ids.length > 1 ? `${nm(ids[0])} and ${ids.length - 1} other${ids.length > 2 ? "s" : ""}` : ids.length === 1 ? nm(ids[0]) : null; })() ?? (isSenior ? "Senior management" : employee.reportingManagerId ? (directory[employee.reportingManagerId] ?? people.find((p) => p.empNo === employee.reportingManagerId)?.name ?? null) : (employee as any).reportingManager?.trim() || null)} />
                <Field label="Level" value={(employee as any).grade} />
                <Field label="Gender" value={employee.gender ? GENDER_LABEL[employee.gender] : null} />
                <Field label="Date of birth" value={fmtDate((employee as any).dateOfBirth)} />
                <Field label="Blood group" value={(employee as any).bloodGroup} />
              </div>
            </Section>

            {/* The server sends these only to those who may see them; salary is never among them for a head. */}
            <Block title="Job" items={[["Shift class", (employee as any).employeeClass], ["Shift", (employee as any).customShiftStart ? `${(employee as any).customShiftStart} - ${(employee as any).customShiftEnd ?? ""}` : null], ["Probation ends", date((employee as any).probationEndDate)], ["Hourly rate", (employee as any).hourlyRate ? `₹${(employee as any).hourlyRate}` : null]]} />
            <Block title="Pay" items={[["Annual CTC", (employee as any).ctcPA ? `₹${Number(String((employee as any).ctcPA).replace(/[^\d.]/g, "") || 0).toLocaleString("en-IN")}` : null]]} />
            <Block title="Bank and statutory" items={[["PAN", employee.panNo], ["Aadhaar", employee.aadhaar], ["UAN (PF)", (employee as any).uanNumber], ["Bank", (employee as any).bankName], ["Account number", (employee as any).bankAccountNumber], ["IFSC", (employee as any).bankIfscCode]]} />
            <Block title="Personal" items={[["Marital status", (employee as any).maritalStatus], ["Nationality", (employee as any).nationality], ["Wedding anniversary", date((employee as any).weddingAnniversary)], ["Present address", (employee as any).presentAddress], ["Permanent address", (employee as any).permanentAddress], ["Permanent mobile", (employee as any).permanentMobile], ["Permanent email", (employee as any).permanentEmail], ["Hobbies", (employee as any).hobbies]]} />
            <Block title="Passport and licence" items={[["Passport", (employee as any).passportNo], ["Passport valid till", date((employee as any).passportExpiry)], ["Driving licence", (employee as any).licenseNo], ["Licence valid till", date((employee as any).licenseExpiry)]]} />
            <Listed title="Family" value={(employee as any).family} />
            <Listed title="Education" value={(employee as any).education} />
            <Listed title="Training before joining" value={(employee as any).training} />
            <Listed title="Earlier jobs" value={(employee as any).employment} />
            <Listed title="Languages" value={(employee as any).languages} />
            <Listed title="References" value={(employee as any).references} />

            <Section title="Documents">
              <EmployeeDocumentsView empNo={employee.EMPNO} />
            </Section>

            {getCurrentUser()?.employee_id === employee.EMPNO
              ? <Section title="Medical policy"><div className="py-3"><MedicalPolicyEditor empNo={employee.EMPNO} canEditPolicy={false} /></div></Section>
              : <MedicalPolicyView empNo={employee.EMPNO} />}

            {training && (
              <Section title="Training history">
                {training.data.length === 0 ? (
                  <p className="py-3 text-body text-muted-foreground">No training assigned yet.</p>
                ) : (
                  <>
                    <p className="py-2 text-caption text-muted-foreground">{training.completed} completed · {training.hours} hours</p>
                    <div className="space-y-2 pb-2">
                      {training.data.map((t) => (
                        <div key={t.id} className="p-3 border border-border rounded-field bg-card flex justify-between items-center gap-3">
                          <div className="min-w-0">
                            <p className="text-body font-medium truncate">{t.title}</p>
                            <p className="text-caption text-muted-foreground">
                              {formatDisplayDate(t.startDate) || "Date not set"}{t.durationHours ? ` · ${t.durationHours} h` : ""}{t.trainer ? ` · ${t.trainer}` : ""}{t.score != null ? ` · score ${t.score}` : ""}{t.certificateNo ? ` · certificate ${t.certificateNo}` : ""}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 text-overline rounded-pill bg-muted text-muted-foreground">{String(t.status).replace(/_/g, " ")}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Section>
            )}
          </div>
        ) : (
          <div className="p-6 text-body text-muted-foreground">We couldn't find employee. It may have been moved or removed.</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
