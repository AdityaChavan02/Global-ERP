import { useCallback, useMemo, useState } from "react";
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

const CHECKLIST_ACTIVITIES = [
  { activity: "Resignation accepted", owner: "HR" },
  { activity: "Exit interview completed", owner: "HR" },
  { activity: "No dues clearance completed", owner: "HR / Finance" },
  { activity: "Company assets returned", owner: "Admin / IT" },
  { activity: "Email and system access disabled", owner: "IT" },
  { activity: "Full and final settlement processed", owner: "Finance" },
  { activity: "Experience and relieving letter issued", owner: "HR" },
  { activity: "Form 16 issued (if applicable)", owner: "HR / Finance" },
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
const SETTLEMENT_LINES = [
  "Salary payable (days)", "Leave encashment", "Reimbursement", "Bonus / incentive", "Other earnings",
  "Notice period recovery", "Advance / loan recovery", "Other deductions",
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

const SLICE_TITLE: Record<ExitSlice, string> = {
  checklist: "Exit Checklist",
  handover: "Handover",
  noDues: "No Dues Clearance",
  settlement: "Full & Final Settlement",
  exitInterview: "Exit Interview",
};

type Row = Record<string, string | boolean>;
const asRows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const asObj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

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

  const load = useCallback(async (id: string) => {
    setBusy(true);
    setNotFound(false);
    try {
      const [caseRes, empRes] = await Promise.all([
        exitApi.get(id),
        getEmployeeByEmpNo(id).catch(() => null),
      ]);
      const emp = empRes as Record<string, string> | null;
      if (caseRes.success && caseRes.data) {
        const c = caseRes.data;
        setXcase(c);
        setHeader({
          employeeName: c.employeeName || emp?.name || "",
          designation: c.designation || emp?.designation || "",
          department: c.department || emp?.department || "",
          dateOfJoining: c.dateOfJoining || (emp?.dateOfJoining ? String(emp.dateOfJoining).slice(0, 10) : ""),
          lastWorkingDay: c.lastWorkingDay || "",
          reason: c.reason || "",
        });
        setSliceData(c[slice]);
      } else {
        // no case yet: prefill the header from the employee record
        if (!emp) { setNotFound(true); setBusy(false); return; }
        setXcase(null);
        setHeader({
          employeeName: emp.name || "",
          designation: emp.designation || "",
          department: emp.department || "",
          dateOfJoining: emp.dateOfJoining ? String(emp.dateOfJoining).slice(0, 10) : "",
          lastWorkingDay: "",
          reason: "",
        });
        setSliceData(null);
      }
      setLoaded({ empNo: id });
    } catch {
      notify.error("Could not load the exit case.");
    } finally {
      setBusy(false);
    }
  }, [slice]);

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
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => { e.preventDefault(); if (empNo.trim()) load(empNo.trim()); }}
        >
          <div className="space-y-1">
            <Label className="text-caption">Employee number</Label>
            <Input value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder="e.g. EMP_MECH_01" className="w-56" />
          </div>
          <Button type="submit" variant="secondary" size="sm" disabled={busy}>
            <Search className="w-3.5 h-3.5" /> Load
          </Button>
          {loaded && xcase && <Badge variant="secondary">{xcase.status}</Badge>}
        </form>

        {notFound && (
          <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">
            No employee found for that number.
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
              {slice === "settlement" && <SettlementForm value={sliceData} onChange={setSliceData} />}
              {slice === "exitInterview" && <ExitInterviewForm value={sliceData} onChange={setSliceData} />}
            </div>

            <div className="flex items-center gap-2">
              <Button onClick={save} disabled={busy}>{busy ? "Saving." : `Save ${SLICE_TITLE[slice]}`}</Button>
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
function ChecklistForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const rows = useMemo(() => {
    const saved = asRows(value);
    return CHECKLIST_ACTIVITIES.map((a) => {
      const hit = saved.find((r) => r.activity === a.activity);
      return { activity: a.activity, owner: a.owner, done: !!hit?.done, remarks: String(hit?.remarks ?? "") };
    });
  }, [value]);
  const set = (i: number, patch: Partial<Row>) => {
    const next = rows.map((r, j) => (j === i ? { ...r, ...patch } : r));
    onChange(next);
  };
  return (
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
  );
}

/* ── handover ─────────────────────────────────────────────────────────────── */
const HANDOVER_SECTIONS = [
  { key: "projects", label: "Project handover", cols: ["Project", "Status", "Pending work", "Handed over to"] },
  { key: "tasks", label: "Task / responsibility handover", cols: ["Task", "Status", "Handed over to", "Remarks"] },
  { key: "documents", label: "Documents handed over", cols: ["Document", "Submitted to", "Remarks", ""] },
  { key: "access", label: "System / access handover", cols: ["System", "User ID", "Transferred to", "Remarks"] },
];
function HandoverForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value) as Record<string, Row[]>;
  const rowsFor = (k: string) => (Array.isArray(data[k]) ? data[k] : []);
  const setSection = (k: string, rows: Row[]) => onChange({ ...data, [k]: rows });
  return (
    <div className="space-y-5">
      {HANDOVER_SECTIONS.map((s) => {
        const rows = rowsFor(s.key);
        return (
          <div key={s.key} className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-label text-foreground">{s.label}</h3>
              <Button type="button" size="sm" variant="ghost" onClick={() => setSection(s.key, [...rows, { c0: "", c1: "", c2: "", c3: "" }])}>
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
                        {[0, 1, 2, 3].map((ci) => (
                          <td key={ci} className="py-1 pr-2">
                            <Input
                              value={String(r[`c${ci}`] ?? "")}
                              onChange={(e) => {
                                const next = rows.map((rr, j) => (j === i ? { ...rr, [`c${ci}`]: e.target.value } : rr));
                                setSection(s.key, next);
                              }}
                              className="h-7 text-caption"
                              placeholder={s.cols[ci] || "-"}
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
            <Input value={String(dept[d]?.remarks ?? "")} onChange={(e) => patch("departments", d, { remarks: e.target.value })} placeholder="Remarks" className="h-7 text-caption flex-1 min-w-[160px]" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <h3 className="text-label text-foreground">Company assets returned</h3>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {NODUES_ASSETS.map((a) => (
            <label key={a} className="flex items-center gap-2 text-caption">
              <input type="checkbox" checked={!!assets[a]?.returned} onChange={(e) => patch("assets", a, { returned: e.target.checked })} />
              {a}
            </label>
          ))}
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
    </div>
  );
}

/* ── settlement ───────────────────────────────────────────────────────────── */
function SettlementForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value);
  const lines = (data.lines ?? {}) as Record<string, Row>;
  const setLine = (k: string, amount: string) => onChange({ ...data, lines: { ...lines, [k]: { amount } } });
  const setField = (k: string, v: string) => onChange({ ...data, [k]: v });
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {SETTLEMENT_LINES.map((l) => (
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
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 border-t border-border pt-3">
        <div className="space-y-1">
          <Label className="text-caption">Net amount payable</Label>
          <Input value={String(data.netPayable ?? "")} onChange={(e) => setField("netPayable", e.target.value)} placeholder="INR" className="h-8 text-caption text-right tabular" />
        </div>
        <div className="space-y-1">
          <Label className="text-caption">Mode of payment</Label>
          <Input value={String(data.modeOfPayment ?? "")} onChange={(e) => setField("modeOfPayment", e.target.value)} placeholder="Bank transfer / cheque" className="h-8 text-caption" />
        </div>
      </div>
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
        {text("enjoyedMost", "What did you enjoy most about working at COMPANY?")}
        {text("factorsInfluencing", "What factors influenced your decision to leave?")}
        {text("improvements", "What improvements would you recommend?")}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-caption">Would you consider rejoining COMPANY?</Label>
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
            <Label className="text-caption">Would you recommend COMPANY as a workplace?</Label>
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
