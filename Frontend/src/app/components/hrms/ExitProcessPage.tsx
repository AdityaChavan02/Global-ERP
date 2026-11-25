import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Combobox } from "../ui/combobox";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { Search, Plus, Trash2, Check } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { DatePicker } from "../ui/date-picker";
import { notify } from "../ui/notify";
import { exitApi, ExitCase, ExitSlice } from "../../services/exitApi";
import { getEmployeeByEmpNo } from "../../services/adminApi";
import { toEmployeePrefill } from "../../hooks/useEmployeePrefill";
import ReminderButton from "../reminders/ReminderButton";
import DownloadPdfButton from "../ui/download-pdf-button";
import {
  buildExitChecklistDoc, buildHandoverDoc, buildNoDuesDoc, buildSettlementDoc, buildExitInterviewDoc,
} from "../../utils/exitFormDocs";

const DOC_BUILDER: Record<ExitSlice, (c: Record<string, unknown>) => string> = {
  checklist: buildExitChecklistDoc,
  handover: buildHandoverDoc,
  noDues: buildNoDuesDoc,
  settlement: buildSettlementDoc,
  exitInterview: buildExitInterviewDoc,
};

const CHECKLIST_ACTIVITIES = [
  { activity: "Resignation accepted", owner: "HR" },
  { activity: "Exit interview completed", owner: "HR" },
  { activity: "No dues clearance completed", owner: "HR / Finance" },
  { activity: "Company assets returned", owner: "Admin / IT" },
  { activity: "Email and system access disabled", owner: "IT" },
  { activity: "Full and final settlement processed (wages due within 2 working days of exit)", owner: "Finance" },
  { activity: "Experience and relieving letter issued", owner: "HR" },
  { activity: "Form 130 (formerly Form 16) issued (if applicable)", owner: "HR / Finance" },
];
const NODUES_DEPTS = ["Reporting Manager", "HR Department", "Finance & Accounts", "Administration / IT"];
const NODUES_ASSETS = [
  "Identity card", "Laptop / desktop", "Charger / docking station", "Mobile phone", "SIM card",
  "Access card / biometric card", "Office keys", "Company documents / files", "Drawings / project documents",
  "Visiting cards", "Other assets",
];
const NODUES_FINANCE = [
  "Salary payable", "Leave encashment", "Notice period recovery / payment", "Advance recovery",
  "Loan recovery", "Other recoveries", "Final settlement amount",
];
const EXIT_REASONS = [
  "Better career opportunity", "Higher education", "Higher compensation", "Relocation",
  "Personal reasons", "Work environment", "Career growth", "Health reasons", "Other",
];
const EXIT_FEEDBACK_ROWS = [
  "Job role and responsibilities", "Reporting manager", "Work environment", "Team cooperation",
  "Learning and development", "Career growth opportunities", "Compensation and benefits", "HR support",
];
const EXIT_RATINGS = ["Excellent", "Good", "Average", "Poor"];
const SETTLEMENT_EARNINGS = ["Salary payable (days)", "Leave encashment", "Reimbursement", "Bonus / incentive", "Other earnings"];
const SETTLEMENT_DEDUCTIONS = ["Notice period recovery", "Advance / loan recovery", "Other deductions"];
const NODUES_OFFICE_USE = [
  "Full and final settlement completed", "Experience letter issued", "Relieving letter issued", "Form 130 (formerly Form 16) issued (if applicable)",
];
const CHECKLIST_APPROVERS: ApproverRow[] = [
  { role: "Reporting Manager", fields: ["name", "date"] },
  { role: "HR Representative", fields: ["name", "date"] },
  { role: "Finance Representative", fields: ["name", "date"] },
];
const HANDOVER_APPROVERS: ApproverRow[] = [
  { role: "Employee declaration", fields: ["date"] },
  { role: "Received by", fields: ["name", "designation", "date"] },
  { role: "Department head", fields: ["name", "date"] },
];
const NODUES_APPROVERS: ApproverRow[] = [
  { role: "Employee declaration", fields: ["date"] },
  { role: "HR confirmation", fields: ["name", "date"] },
  { role: "Department head", fields: ["name", "date"] },
  { role: "HR head", fields: ["name", "date"] },
  { role: "Finance head", fields: ["name", "date"] },
];
const SETTLEMENT_APPROVERS: ApproverRow[] = [
  { role: "Employee", fields: ["date"] },
  { role: "Prepared by (HR)", fields: ["name", "date"] },
  { role: "Approved by", fields: ["name", "date"] },
];
const toNum = (v: unknown) => {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const inr = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

const SLICE_TITLE: Record<ExitSlice, string> = {
  checklist: "Exit Checklist",
  handover: "Handover",
  noDues: "No Dues Clearance",
  settlement: "Full & Final Settlement",
  exitInterview: "Exit Interview",
};


const SLICE_PATH: Record<ExitSlice, string> = {
  checklist: "/hrms/exit/checklist",
  exitInterview: "/hrms/exit/interview",
  handover: "/hrms/exit/handover",
  noDues: "/hrms/exit/no-dues",
  settlement: "/hrms/exit/settlement",
};

/** Everyone in the company, so the person can be found by name instead of an employee number. */
function useDirectory(): DirectoryEmployee[] {
  const [d, setD] = useState<DirectoryEmployee[]>([]);
  useEffect(() => { tasksApi.directory().then((r) => r.success && setD(r.employees)).catch(() => undefined); }, []);
  return d;
}
type Row = Record<string, string | boolean>;
const asRows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const asObj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

type ApproverField = "name" | "designation" | "date";
type ApproverRow = { role: string; fields: ApproverField[] };
const APPROVER_FIELD_LABEL: Record<ApproverField, string> = { name: "Name", designation: "Designation", date: "Date" };

/** Shared sign-off block used by every exit form. Stores value[role][field]. */
function ApprovalRows({ title, rows, value, onChange }: {
  title: string;
  rows: ApproverRow[];
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const data = asObj(value);
  const set = (role: string, field: ApproverField, v: string) =>
    onChange({ ...data, [role]: { ...asObj(data[role]), [field]: v } });
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <h3 className="text-label text-foreground">{title}</h3>
      <div className="space-y-2">
        {rows.map((r) => {
          const rd = asObj(data[r.role]);
          return (
            <div key={r.role} className="flex flex-wrap items-center gap-2">
              <span className="text-caption text-muted-foreground w-44">{r.role}</span>
              {r.fields.map((f) =>
                f === "date" ? (
                  <DatePicker
                    key={f}
                    value={(rd[f] as string) || null}
                    onChange={(v) => set(r.role, f, v ?? "")}
                    size="sm"
                    className="w-40"
                  />
                ) : (
                  <Input
                    key={f}
                    value={String(rd[f] ?? "")}
                    onChange={(e) => set(r.role, f, e.target.value)}
                    placeholder={APPROVER_FIELD_LABEL[f]}
                    className="h-7 text-caption w-44"
                  />
                ),
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ExitProcessPage({ slice }: { slice: ExitSlice }) {
  const [empNo, setEmpNo] = useState("");
  const [loaded, setLoaded] = useState<{ empNo: string } | null>(null);
  const [xcase, setXcase] = useState<ExitCase | null>(null);
  const [header, setHeader] = useState({
    employeeName: "", designation: "", department: "", dateOfJoining: "", lastWorkingDay: "", reason: "",
  });
  const [sliceData, setSliceData] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const directory = useDirectory();
  const [searchParams] = useSearchParams();
  const [person, setPerson] = useState<{ name: string; designation: string; department: string; joined: string; tenure: string; manager: string; status: string } | null>(null);

  const load = useCallback(async (id: string) => {
    setBusy(true);
    setNotFound(false);
    try {
      const [caseRes, empRes] = await Promise.all([
        // A person with no exit case yet answers "not found": that is the normal start, not an error.
        exitApi.get(id).catch((e: unknown) => {
          if (/no exit case/i.test(String((e as { message?: string })?.message ?? ""))) return { success: false as const, data: null };
          throw e;
        }),
        getEmployeeByEmpNo(id).catch(() => null),
      ]);
      const emp = toEmployeePrefill(empRes as Record<string, unknown> | null);
      if (caseRes.success && caseRes.data) {
        const c = caseRes.data;
        setXcase(c);
        setHeader({
          employeeName: c.employeeName || emp?.employeeName || "",
          designation: c.designation || emp?.designation || "",
          department: c.department || emp?.department || "",
          dateOfJoining: c.dateOfJoining || emp?.dateOfJoining || "",
          lastWorkingDay: c.lastWorkingDay || "",
          reason: c.reason || "",
        });
        setSliceData(c[slice]);
      } else {
        // no case yet: prefill the header from the employee record
        if (!emp) { setNotFound(true); setBusy(false); return; }
        setXcase(null);
        setHeader({
          employeeName: emp.employeeName,
          designation: emp.designation,
          department: emp.department,
          dateOfJoining: emp.dateOfJoining,
          lastWorkingDay: "",
          reason: "",
        });
        setSliceData(null);
      }
      const raw = ((empRes as { data?: Record<string, unknown> } | null)?.data ?? empRes ?? {}) as Record<string, any>;
      const doj = raw.dateOfJoining ? new Date(String(raw.dateOfJoining)) : null;
      setPerson({
        name: String(raw.name ?? header.employeeName ?? id).trim(),
        designation: String(raw.designation ?? ""),
        department: String(raw.department ?? ""),
        joined: doj ? doj.toLocaleDateString("en-GB") : "",
        tenure: doj ? String(Math.round(((Date.now() - doj.getTime()) / (365.25 * 86400000)) * 10) / 10) : "-",
        manager: String(raw.reportingManager ?? ""),
        status: String(raw.status ?? ""),
      });
      setLoaded({ empNo: id });
    } catch {
      notify.error("Could not load the exit case.");
    } finally {
      setBusy(false);
    }
  }, [slice]);
  // A link from the dashboard or from another exit form opens straight on the person.
  const wanted = searchParams.get("emp");
  useEffect(() => {
    if (wanted) { setEmpNo(wanted); void load(wanted); }
  }, [wanted, load]);

  const save = async () => {
    if (!loaded) return;
    setBusy(true);
    try {
      const res = await exitApi.save(loaded.empNo, {
        employeeName: header.employeeName,
        designation: header.designation || null,
        department: header.department || null,
        dateOfJoining: header.dateOfJoining || null,
        lastWorkingDay: header.lastWorkingDay || null,
        reason: header.reason || null,
        [slice]: sliceData ?? null,
      });
      if (res.success) {
        setXcase(res.data);
        notify.success(`${SLICE_TITLE[slice]} saved.`);
      } else {
        notify.error(res.message || "Save was rejected.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer title={SLICE_TITLE[slice]}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 w-72">
            <Label className="text-caption">Employee</Label>
            <Combobox
              value={empNo}
              onChange={(v) => { setEmpNo(v); if (v) load(v); }}
              options={directory.map((d) => ({ value: d.EMPNO, label: d.name, hint: [d.department, d.EMPNO].filter(Boolean).join(" · ") }))}
              placeholder="Search by name"
              searchPlaceholder="Type a name or department..."
            />
          </div>
          {busy && <span className="text-caption text-muted-foreground">Loading.</span>}
          {loaded && xcase && <Badge variant="secondary">{xcase.status}</Badge>}
          {loaded && !notFound && (
            <ReminderButton entityType="ExitCase" entityId={loaded.empNo} title={`${SLICE_TITLE[slice]}: ${header.employeeName || loaded.empNo}`} />
          )}
        </div>

        {notFound && (
          <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">
            No employee found.
          </div>
        )}

        {loaded && !notFound && person && (
          <div className="bg-card border border-border rounded-card p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="min-w-0">
                <div className="text-section text-foreground truncate">{person.name}</div>
                <div className="text-caption text-muted-foreground">{person.designation || "-"} · {person.department || "-"} · {loaded.empNo}</div>
              </div>
              <div className="flex flex-wrap gap-4 text-caption text-muted-foreground ml-auto">
                <span>Joined <strong className="text-foreground">{person.joined || "-"}</strong></span>
                <span>Years with us <strong className="text-foreground">{person.tenure}</strong></span>
                <span>Reports to <strong className="text-foreground">{person.manager || "-"}</strong></span>
                <span>Status <strong className="text-foreground">{person.status || "-"}</strong></span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {(Object.keys(SLICE_TITLE) as ExitSlice[]).map((s) => {
                const done = xcase && xcase[s] != null && !(Array.isArray(xcase[s]) && (xcase[s] as unknown[]).length === 0);
                return (
                  <Link key={s} to={`${SLICE_PATH[s]}?emp=${loaded.empNo}`} className={`inline-flex items-center gap-1.5 rounded-field border px-2.5 py-1 text-caption ${s === slice ? "border-primary bg-primary/5 text-primary" : "border-border text-foreground hover:bg-muted"}`}>
                    {done ? <Check className="w-3 h-3 text-good" /> : <span className="w-3 h-3 rounded-full border border-border" />} {SLICE_TITLE[s]}
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {loaded && !notFound && (
          <>
            <div className="bg-card border border-border rounded-card p-4 grid gap-3 sm:grid-cols-3">
              <HdrField label="Employee name" value={header.employeeName} onChange={(v) => setHeader((h) => ({ ...h, employeeName: v }))} />
              <HdrField label="Designation" value={header.designation} onChange={(v) => setHeader((h) => ({ ...h, designation: v }))} />
              <HdrField label="Department" value={header.department} onChange={(v) => setHeader((h) => ({ ...h, department: v }))} />
              <div className="space-y-1">
                <Label className="text-caption">Date of joining</Label>
                <DatePicker value={header.dateOfJoining || null} onChange={(v) => setHeader((h) => ({ ...h, dateOfJoining: v ?? "" }))} size="sm" className="w-full" />
              </div>
              <div className="space-y-1">
                <Label className="text-caption">Last working day</Label>
                <DatePicker value={header.lastWorkingDay || null} onChange={(v) => setHeader((h) => ({ ...h, lastWorkingDay: v ?? "" }))} size="sm" className="w-full" />
              </div>
              <HdrField label="Reason for separation" value={header.reason} onChange={(v) => setHeader((h) => ({ ...h, reason: v }))} />
            </div>

            <div className="bg-card border border-border rounded-card p-4">
              {slice === "checklist" && <ChecklistForm value={sliceData} onChange={setSliceData} />}
              {slice === "handover" && <HandoverForm value={sliceData} onChange={setSliceData} />}
              {slice === "noDues" && <NoDuesForm value={sliceData} onChange={setSliceData} />}
              {slice === "settlement" && <SettlementForm value={sliceData} onChange={setSliceData} empNo={loaded.empNo} />}
              {slice === "exitInterview" && <ExitInterviewForm value={sliceData} onChange={setSliceData} />}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={save} disabled={busy}>{busy ? "Saving." : `Save ${SLICE_TITLE[slice]}`}</Button>
              {slice === "exitInterview" && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    const email = window.prompt("Email address to send the exit interview link to (leave blank to just copy the link):", "") ?? "";
                    setBusy(true);
                    try {
                      const r = await exitApi.sendInterviewToken(loaded.empNo, email.trim() || undefined);
                      if (r.success) {
                        await navigator.clipboard?.writeText(r.url).catch(() => {});
                        notify.success(r.emailed ? "Sent to the employee. Link also copied." : "Link copied to clipboard.");
                      } else notify.error(r.message || "Could not create the link.");
                    } catch { notify.error("Could not reach the server."); }
                    finally { setBusy(false); }
                  }}
                >
                  Send to employee
                </Button>
              )}
              <DownloadPdfButton
                filename={`${slice}-${loaded.empNo}`}
                label={`${SLICE_TITLE[slice]} PDF`}
                html={() => DOC_BUILDER[slice]({
                  employeeId: loaded.empNo,
                  employeeName: header.employeeName,
                  designation: header.designation,
                  department: header.department,
                  dateOfJoining: header.dateOfJoining,
                  lastWorkingDay: header.lastWorkingDay,
                  reason: header.reason,
                  [slice]: sliceData,
                })}
              />
              {xcase && <span className="text-caption text-muted-foreground">Last saved {new Date(xcase.updatedAt).toLocaleString()}</span>}
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}

function HdrField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} className="h-8 text-caption" />
    </div>
  );
}

/* ── checklist ────────────────────────────────────────────────────────────── */
// Slice shape: { items: Row[], approvals: {...} }. A bare array is the legacy
// shape (activities only) and is read transparently.
function ChecklistForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const obj = Array.isArray(value) ? { items: value } : asObj(value);
  const rows = useMemo(() => {
    const saved = asRows(obj.items);
    return CHECKLIST_ACTIVITIES.map((a) => {
      const hit = saved.find((r) => r.activity === a.activity);
      return { activity: a.activity, owner: a.owner, done: !!hit?.done, remarks: String(hit?.remarks ?? "") };
    });
  }, [obj.items]);
  const set = (i: number, patch: Partial<Row>) =>
    onChange({ ...obj, items: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto">
        <table className="w-full text-caption">
          <thead><tr className="text-overline text-muted-foreground">
            <th className="text-left font-medium py-1.5">Activity</th>
            <th className="text-left font-medium py-1.5 w-28">Owner</th>
            <th className="text-center font-medium py-1.5 w-16">Done</th>
            <th className="text-left font-medium py-1.5">Remarks</th>
          </tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.activity} className="border-t border-border">
                <td className="py-1.5 text-foreground">{r.activity}</td>
                <td className="py-1.5 text-muted-foreground">{r.owner}</td>
                <td className="py-1.5 text-center">
                  <input type="checkbox" checked={r.done} onChange={(e) => set(i, { done: e.target.checked })} />
                </td>
                <td className="py-1.5">
                  <Input value={r.remarks} onChange={(e) => set(i, { remarks: e.target.value })} placeholder="Optional" className="h-7 text-caption" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ApprovalRows title="Approvals" rows={CHECKLIST_APPROVERS} value={obj.approvals} onChange={(v) => onChange({ ...obj, approvals: v })} />
    </div>
  );
}

/* ── handover ─────────────────────────────────────────────────────────────── */
const HANDOVER_SECTIONS = [
  { key: "projects", label: "Project handover", cols: ["Project", "Location", "Status", "Pending work", "Handed over to", "Remarks"] },
  { key: "tasks", label: "Task / responsibility handover", cols: ["Task", "Status", "Handed over to", "Remarks"] },
  { key: "documents", label: "Documents handed over", cols: ["Document", "Submitted to", "Remarks"] },
  { key: "access", label: "System / access handover", cols: ["System", "User ID", "Transferred to", "Remarks"] },
];
function HandoverForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value);
  const rowsFor = (k: string) => (Array.isArray(data[k]) ? (data[k] as Row[]) : []);
  const setSection = (k: string, rows: Row[]) => onChange({ ...data, [k]: rows });
  return (
    <div className="space-y-5">
      {HANDOVER_SECTIONS.map((s) => {
        const rows = rowsFor(s.key);
        return (
          <div key={s.key} className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-label text-foreground">{s.label}</h3>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSection(s.key, [...rows, Object.fromEntries(s.cols.map((_, i) => [`c${i}`, ""]))])}
              >
                <Plus className="w-3.5 h-3.5" /> Add row
              </Button>
            </div>
            {rows.length === 0 ? (
              <p className="text-caption text-muted-foreground">Nothing added.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-caption">
                  <thead><tr className="text-overline text-muted-foreground">
                    {s.cols.map((c, i) => <th key={i} className="text-left font-medium py-1.5">{c}</th>)}
                    <th className="w-8" />
                  </tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-t border-border">
                        {s.cols.map((c, ci) => (
                          <td key={ci} className="py-1 pr-2">
                            <Input
                              value={String(r[`c${ci}`] ?? "")}
                              onChange={(e) => {
                                const next = rows.map((rr, j) => (j === i ? { ...rr, [`c${ci}`]: e.target.value } : rr));
                                setSection(s.key, next);
                              }}
                              className="h-7 text-caption"
                              placeholder={c || "-"}
                            />
                          </td>
                        ))}
                        <td className="py-1 text-center">
                          <button type="button" onClick={() => setSection(s.key, rows.filter((_, j) => j !== i))} className="text-muted-foreground/60 hover:text-crit">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}

      <div className="space-y-1">
        <Label className="text-caption">Pending issues / important notes</Label>
        <textarea
          value={String(data.notes ?? "")}
          onChange={(e) => onChange({ ...data, notes: e.target.value })}
          rows={3}
          className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption"
        />
      </div>

      <ApprovalRows title="Declaration and approval" rows={HANDOVER_APPROVERS} value={data.approvals} onChange={(v) => onChange({ ...data, approvals: v })} />
    </div>
  );
}

/* ── no dues ──────────────────────────────────────────────────────────────── */
function NoDuesForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value);
  const dept = (data.departments ?? {}) as Record<string, Row>;
  const assets = (data.assets ?? {}) as Record<string, Row>;
  const finance = (data.finance ?? {}) as Record<string, Row>;
  const patch = (section: string, key: string, p: Partial<Row>) => {
    const cur = (data[section] ?? {}) as Record<string, Row>;
    onChange({ ...data, [section]: { ...cur, [key]: { ...(cur[key] ?? {}), ...p } } });
  };
  const officeUse = asObj(data.officeUse) as Record<string, boolean>;
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 className="text-label text-foreground">Departmental clearance</h3>
        {NODUES_DEPTS.map((d) => (
          <div key={d} className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-caption w-52">
              <input type="checkbox" checked={!!dept[d]?.cleared} onChange={(e) => patch("departments", d, { cleared: e.target.checked })} />
              {d}
            </label>
            <Input value={String(dept[d]?.remarks ?? "")} onChange={(e) => patch("departments", d, { remarks: e.target.value })} placeholder="Remarks" className="h-7 text-caption flex-1 min-w-[140px]" />
            <Input value={String(dept[d]?.signatory ?? "")} onChange={(e) => patch("departments", d, { signatory: e.target.value })} placeholder="Authorised signatory" className="h-7 text-caption w-44" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <h3 className="text-label text-foreground">Company assets returned</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-caption">
            <thead><tr className="text-overline text-muted-foreground">
              <th className="text-left font-medium py-1.5">Item</th>
              <th className="text-center font-medium py-1.5 w-20">Returned</th>
              <th className="text-center font-medium py-1.5 w-16">N/A</th>
              <th className="text-left font-medium py-1.5">Remarks</th>
            </tr></thead>
            <tbody>
              {NODUES_ASSETS.map((a) => (
                <tr key={a} className="border-t border-border">
                  <td className="py-1.5 text-foreground">{a}</td>
                  <td className="py-1.5 text-center">
                    <input type="checkbox" checked={!!assets[a]?.returned} onChange={(e) => patch("assets", a, { returned: e.target.checked, na: e.target.checked ? false : assets[a]?.na })} />
                  </td>
                  <td className="py-1.5 text-center">
                    <input type="checkbox" checked={!!assets[a]?.na} onChange={(e) => patch("assets", a, { na: e.target.checked, returned: e.target.checked ? false : assets[a]?.returned })} />
                  </td>
                  <td className="py-1.5">
                    <Input value={String(assets[a]?.remarks ?? "")} onChange={(e) => patch("assets", a, { remarks: e.target.value })} placeholder="Optional" className="h-7 text-caption" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="space-y-2">
        <h3 className="text-label text-foreground">Finance clearance</h3>
        {NODUES_FINANCE.map((f) => (
          <div key={f} className="flex flex-wrap items-center gap-3">
            <span className="text-caption w-56">{f}</span>
            <Input value={String(finance[f]?.status ?? "")} onChange={(e) => patch("finance", f, { status: e.target.value })} placeholder="Amount / status" className="h-7 text-caption flex-1 min-w-[160px]" />
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-border pt-4">
        <h3 className="text-label text-foreground">For office use only</h3>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {NODUES_OFFICE_USE.map((o) => (
            <label key={o} className="flex items-center gap-2 text-caption">
              <input
                type="checkbox"
                checked={!!officeUse[o]}
                onChange={(e) => onChange({ ...data, officeUse: { ...officeUse, [o]: e.target.checked } })}
              />
              {o}
            </label>
          ))}
        </div>
      </div>
      <ApprovalRows title="Declaration and approval" rows={NODUES_APPROVERS} value={data.approvals} onChange={(v) => onChange({ ...data, approvals: v })} />
    </div>
  );
}

/* ── settlement ───────────────────────────────────────────────────────────── */
function SettlementForm({ value, onChange, empNo }: { value: unknown; onChange: (v: unknown) => void; empNo: string }) {
  const data = asObj(value);
  const lines = (data.lines ?? {}) as Record<string, Row>;
  const clearance = (data.deptClearance ?? {}) as Record<string, Row>;
  const [suggesting, setSuggesting] = useState(false);
  const setLine = (k: string, amount: string) => onChange({ ...data, lines: { ...lines, [k]: { amount } } });
  const setField = (k: string, v: string) => onChange({ ...data, [k]: v });
  const setClearance = (d: string, p: Partial<Row>) =>
    onChange({ ...data, deptClearance: { ...clearance, [d]: { ...(clearance[d] ?? {}), ...p } } });

  const autoFill = async () => {
    setSuggesting(true);
    try {
      const r = await exitApi.settlementSuggestion(empNo);
      if (!r.success || !r.data) {
        notify.error(r.message || "Could not compute the figures.");
        return;
      }
      const merged = { ...lines };
      for (const [k, v] of Object.entries(r.data.lines)) merged[k] = { amount: String(v) };
      onChange({ ...data, lines: merged, suggestionBasis: r.data.basis });
      notify.success("Filled from salary, attendance and leave records. Review before saving.");
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setSuggesting(false);
    }
  };

  const totalA = SETTLEMENT_EARNINGS.reduce((n, l) => n + toNum(lines[l]?.amount), 0);
  const totalB = SETTLEMENT_DEDUCTIONS.reduce((n, l) => n + toNum(lines[l]?.amount), 0);
  const net = totalA - totalB;

  const lineInput = (l: string) => (
    <div key={l} className="flex items-center gap-3">
      <span className="text-caption w-56">{l}</span>
      <Input
        value={String(lines[l]?.amount ?? "")}
        onChange={(e) => setLine(l, e.target.value)}
        inputMode="numeric"
        placeholder="INR"
        className="h-7 text-caption w-40 text-right tabular"
      />
    </div>
  );

  const basis = Array.isArray(data.suggestionBasis) ? (data.suggestionBasis as string[]) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={autoFill} disabled={suggesting}>
          {suggesting ? "Computing." : "Auto-fill from records"}
        </Button>
        <span className="text-caption text-muted-foreground">Pulls salary payable, leave encashment and gratuity from the salary structure, attendance and leave balance.</span>
      </div>
      {basis.length > 0 && (
        <ul className="text-caption text-muted-foreground list-disc pl-5 space-y-0.5">
          {basis.map((b, i) => <li key={i}>{b}</li>)}
        </ul>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-caption">Date of resignation</Label>
          <DatePicker value={(data.resignationDate as string) || null} onChange={(v) => setField("resignationDate", v ?? "")} size="sm" className="w-full" />
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-label text-foreground">Earnings</h3>
        {SETTLEMENT_EARNINGS.map(lineInput)}
        <div className="flex items-center gap-3 border-t border-border pt-2">
          <span className="text-caption w-56 font-medium text-foreground">Total earnings (A)</span>
          <span className="text-caption w-40 text-right tabular font-medium text-foreground">{inr(totalA)}</span>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-label text-foreground">Deductions</h3>
        {SETTLEMENT_DEDUCTIONS.map(lineInput)}
        <div className="flex items-center gap-3 border-t border-border pt-2">
          <span className="text-caption w-56 font-medium text-foreground">Total deductions (B)</span>
          <span className="text-caption w-40 text-right tabular font-medium text-foreground">{inr(totalB)}</span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 border-t border-border pt-3">
        <div className="space-y-1">
          <Label className="text-caption">Net amount payable (A - B)</Label>
          <div className="flex items-center gap-2">
            <Input value={String(data.netPayable ?? "")} onChange={(e) => setField("netPayable", e.target.value)} placeholder={inr(net)} className="h-8 text-caption text-right tabular" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setField("netPayable", String(net))}>Use A - B</Button>
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-caption">Mode of payment</Label>
          <Input value={String(data.modeOfPayment ?? "")} onChange={(e) => setField("modeOfPayment", e.target.value)} placeholder="Bank transfer / cheque" className="h-8 text-caption" />
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-4">
        <h3 className="text-label text-foreground">Department clearance</h3>
        {NODUES_DEPTS.map((d) => (
          <div key={d} className="flex flex-wrap items-center gap-3">
            <span className="text-caption w-52">{d}</span>
            <Input value={String(clearance[d]?.status ?? "")} onChange={(e) => setClearance(d, { status: e.target.value })} placeholder="Status" className="h-7 text-caption w-32" />
            <Input value={String(clearance[d]?.signature ?? "")} onChange={(e) => setClearance(d, { signature: e.target.value })} placeholder="Signed by" className="h-7 text-caption w-44" />
          </div>
        ))}
      </div>

      <ApprovalRows title="Declaration and approval" rows={SETTLEMENT_APPROVERS} value={data.approvals} onChange={(v) => onChange({ ...data, approvals: v })} />

      <p className="text-caption text-good inline-flex items-center gap-1">
        <Check className="w-3.5 h-3.5" /> Recorded against the exit case; the employee acknowledges receipt on the printed form.
      </p>
    </div>
  );
}

/* ── exit interview ───────────────────────────────────────────────────────── */
function ExitInterviewForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value);
  const reasons = Array.isArray(data.reasons) ? (data.reasons as string[]) : [];
  const ratings = asObj(data.ratings) as Record<string, string>;
  const setField = (k: string, v: string) => onChange({ ...data, [k]: v });
  const toggleReason = (r: string) =>
    onChange({ ...data, reasons: reasons.includes(r) ? reasons.filter((x) => x !== r) : [...reasons, r] });
  const setRating = (row: string, v: string) => onChange({ ...data, ratings: { ...ratings, [row]: v } });

  const text = (k: string, label: string, rows = 2) => (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      <textarea
        value={String(data[k] ?? "")}
        onChange={(e) => setField(k, e.target.value)}
        rows={rows}
        className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption"
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label className="text-caption">Reporting manager</Label>
          <Input value={String(data.reportingManager ?? "")} onChange={(e) => setField("reportingManager", e.target.value)} placeholder="Manager name" className="h-8 text-caption" />
        </div>
        <div className="space-y-1">
          <Label className="text-caption">Interview date</Label>
          <DatePicker value={(data.interviewDate as string) || null} onChange={(v) => setField("interviewDate", v ?? "")} size="sm" className="w-full" />
        </div>
        <div className="space-y-1">
          <Label className="text-caption">Interview conducted by</Label>
          <Input value={String(data.conductedBy ?? "")} onChange={(e) => setField("conductedBy", e.target.value)} placeholder="HR representative" className="h-8 text-caption" />
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-label text-foreground">Reason for leaving</h3>
        <div className="grid gap-1.5 sm:grid-cols-3">
          {EXIT_REASONS.map((r) => (
            <label key={r} className="flex items-center gap-2 text-caption">
              <input type="checkbox" checked={reasons.includes(r)} onChange={() => toggleReason(r)} />
              {r}
            </label>
          ))}
        </div>
        {reasons.includes("Other") && (
          <Input
            value={String(data.reasonOther ?? "")}
            onChange={(e) => setField("reasonOther", e.target.value)}
            placeholder="Please specify"
            className="h-8 text-caption max-w-sm"
          />
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-label text-foreground">Employee feedback</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-caption">
            <thead>
              <tr className="text-overline text-muted-foreground">
                <th className="text-left font-medium py-1.5">Particular</th>
                {EXIT_RATINGS.map((r) => <th key={r} className="font-medium px-2 py-1.5 text-center">{r}</th>)}
              </tr>
            </thead>
            <tbody>
              {EXIT_FEEDBACK_ROWS.map((row) => (
                <tr key={row} className="border-t border-border">
                  <td className="py-1.5 text-foreground">{row}</td>
                  {EXIT_RATINGS.map((r) => (
                    <td key={r} className="text-center px-2 py-1.5">
                      <input type="radio" name={`eir-${row}`} checked={ratings[row] === r} onChange={() => setRating(row, r)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-label text-foreground">Feedback and suggestions</h3>
        {text("enjoyedMost", "What did you enjoy most about working at Engineering Cluster Pune?")}
        {text("factorsInfluencing", "What factors influenced your decision to leave?")}
        {text("improvements", "What improvements would you recommend?")}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-caption">Would you consider rejoining Engineering Cluster Pune?</Label>
            <div className="flex gap-4 text-caption pt-1">
              {["Yes", "No", "Maybe"].map((o) => (
                <label key={o} className="flex items-center gap-1.5">
                  <input type="radio" name="eir-rejoin" checked={data.wouldRejoin === o} onChange={() => setField("wouldRejoin", o)} />
                  {o}
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Would you recommend Engineering Cluster Pune as a workplace?</Label>
            <div className="flex gap-4 text-caption pt-1">
              {["Yes", "No"].map((o) => (
                <label key={o} className="flex items-center gap-1.5">
                  <input type="radio" name="eir-recommend" checked={data.wouldRecommend === o} onChange={() => setField("wouldRecommend", o)} />
                  {o}
                </label>
              ))}
            </div>
          </div>
        </div>
        {text("additionalComments", "Additional comments")}
      </div>

      <div className="space-y-1 border-t border-border pt-4">
        <Label className="text-caption">HR remarks</Label>
        <textarea
          value={String(data.hrRemarks ?? "")}
          onChange={(e) => setField("hrRemarks", e.target.value)}
          rows={2}
          placeholder="For HR use"
          className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption"
        />
      </div>
    </div>
  );
}
