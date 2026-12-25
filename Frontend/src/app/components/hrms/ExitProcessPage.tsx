import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Check, Plus, Trash2 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import ExitTabs from "./exit/ExitTabs";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { DatePicker } from "../ui/date-picker";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { notify } from "../ui/notify";
import { exitApi, ExitCase, ExitSlice } from "../../services/exitApi";
import { getEmployeeByEmpNo } from "../../services/adminApi";
import { request } from "../../services/apiClient";
import { toEmployeePrefill } from "../../hooks/useEmployeePrefill";
import ReminderButton from "../reminders/ReminderButton";
import DownloadPdfButton from "../ui/download-pdf-button";
import {
  buildExitChecklistDoc, buildHandoverDoc, buildNoDuesDoc, buildSettlementDoc, buildExitInterviewDoc,
} from "../../utils/exitFormDocs";
import { ExitCases } from "./ExitOverviewPage";
import { useExitSteps } from "./exit/useExitSteps";
import InterviewQuestions from "./exit/InterviewQuestions";
import { AREA, asList, asObj, Card, Choices, day, Fold, progress, STEPS, Tick, type Obj } from "./exit/ExitUi";
import { Hint } from "../ui/hint";

import { askConfirm } from "../ui/confirm-dialog";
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


type Row = Record<string, string | boolean>;
type ApproverField = "name" | "designation" | "date";
type ApproverRow = { role: string; fields: ApproverField[] };
const APPROVER_FIELD_LABEL: Record<ApproverField, string> = { name: "Name", designation: "Designation", date: "Date" };
const ASSET_ITEM: Record<string, string> = { COMPUTER: "Laptop / desktop", PHONE: "Mobile phone" };

/** The names written on the printed form. Closed until someone needs it. */
function ApprovalRows({ title, rows, value, onChange }: { title: string; rows: ApproverRow[]; value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value);
  const set = (role: string, field: ApproverField, v: string) => onChange({ ...data, [role]: { ...asObj(data[role]), [field]: v } });
  const filled = rows.filter((r) => Object.values(asObj(data[r.role])).some(Boolean)).length;
  return (
    <Fold title={title} note={`For the printed form. ${filled} of ${rows.length} filled.`}>
      {rows.map((r) => {
        const rd = asObj(data[r.role]);
        return (
          <div key={r.role} className="space-y-1.5">
            <div className="text-caption font-medium text-foreground">{r.role}</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {r.fields.map((f) => f === "date"
                ? <DatePicker key={f} value={(rd[f] as string) || null} onChange={(v) => set(r.role, f, v ?? "")} size="sm" className="w-full" />
                : <Input key={f} aria-label={`${r.role} ${APPROVER_FIELD_LABEL[f]}`} value={String(rd[f] ?? "")} onChange={(e) => set(r.role, f, e.target.value)} placeholder={APPROVER_FIELD_LABEL[f]} />)}
            </div>
          </div>
        );
      })}
    </Fold>
  );
}

/** Company assets this person still has, from the asset register. Nothing to show if the viewer may not look. */
interface Held { id: string; code: string; name: string; category: string; assignedTo: string | null }
function useHeldAssets(empNo: string): Held[] {
  const [held, setHeld] = useState<Held[]>([]);
  useEffect(() => {
    let alive = true;
    setHeld([]);
    request<{ success: boolean; data: Held[] }>("/asset-register/items")
      .then((r) => alive && setHeld((r.data ?? []).filter((a) => a.assignedTo === empNo)))
      .catch(() => undefined);
    return () => { alive = false; };
  }, [empNo]);
  return held;
}

function HeldAssets({ held }: { held: Held[] }) {
  if (!held.length) return null;
  return (
    <div className="rounded-field border border-warn/40 bg-warn-soft px-3 py-2">
      <div className="text-caption font-semibold text-foreground">Still with them in the asset register</div>
      {held.map((a) => (
        <Link key={a.id} to={`/hrms/asset-register?open=${a.id}`} className="flex min-h-10 items-center justify-between gap-3 text-caption text-primary">
          <span className="truncate">{a.name}</span><span className="shrink-0">{a.code} · Take back</span>
        </Link>
      ))}
    </div>
  );
}

export default function ExitProcessPage({ slice }: { slice: ExitSlice }) {
  const [params] = useSearchParams();
  const empNo = params.get("emp") ?? "";
  return (
    <PageContainer title={SLICE_TITLE[slice]}>
      {(slice === "checklist" || slice === "exitInterview" || slice === "handover") && <ExitTabs />}
      {empNo ? <ExitStep key={`${slice}:${empNo}`} slice={slice} empNo={empNo} /> : <ExitCases step={slice} />}
    </PageContainer>
  );
}

type Head = { employeeName: string; designation: string; department: string; dateOfJoining: string; lastWorkingDay: string; reason: string };

function ExitStep({ slice, empNo }: { slice: ExitSlice; empNo: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<"loading" | "ready" | "missing" | "failed">("loading");
  const [xcase, setXcase] = useState<ExitCase | null>(null);
  const [header, setHeader] = useState<Head>({ employeeName: "", designation: "", department: "", dateOfJoining: "", lastWorkingDay: "", reason: "" });
  const [sliceData, setSliceData] = useState<unknown>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const held = useHeldAssets(empNo);
  const steps = useExitSteps();

  const load = useCallback(async () => {
    try {
      const [caseRes, empRes] = await Promise.all([
        // A person with no exit case yet answers "not found": that is the normal start, not an error.
        exitApi.get(empNo).catch((e: unknown) => {
          if (/no exit case/i.test(String((e as { message?: string })?.message ?? ""))) return { success: false as const, data: null };
          throw e;
        }),
        getEmployeeByEmpNo(empNo).catch(() => null),
      ]);
      const emp = toEmployeePrefill(empRes as Record<string, unknown> | null);
      const c = caseRes.success ? caseRes.data : null;
      if (!c && !emp) { setState("missing"); return; }
      setXcase(c);
      setHeader({
        employeeName: c?.employeeName || emp?.employeeName || "",
        designation: c?.designation || emp?.designation || "",
        department: c?.department || emp?.department || "",
        dateOfJoining: c?.dateOfJoining || emp?.dateOfJoining || "",
        lastWorkingDay: c?.lastWorkingDay || "",
        reason: c?.reason || "",
      });
      setSliceData(c ? c[slice] : null);
      setState("ready");
    } catch {
      setState("failed");
    }
  }, [empNo, slice]);
  useEffect(() => { void load(); }, [load]);
  // The current step is in view even when it is the last one on a narrow screen.
  useEffect(() => { bar.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", inline: "center" }); }, [state]);

  const change = (v: unknown) => { setSliceData(v); setDirty(true); };
  const changeHead = (patch: Partial<Head>) => { setHeader((h) => ({ ...h, ...patch })); setDirty(true); };
  const leave = async (to: string) => { if (!dirty || (await askConfirm("Leave without saving your changes?"))) navigate(to); };

  const save = async () => {
    setBusy(true);
    try {
      const res = await exitApi.save(empNo, {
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
        setSliceData(res.data[slice]);
        setDirty(false);
        notify.success(`${SLICE_TITLE[slice]} saved.`);
      } else notify.error(res.message || "We couldn't save that. Please check the details and try again.");
    } catch (e) {
      notify.error((e as { message?: string })?.message || "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") return <p className="py-10 text-center text-muted-foreground">Loading...</p>;
  if (state !== "ready") {
    return (
      <div className="space-y-3 py-8 text-center">
        <p className="text-body text-foreground">{state === "missing" ? "No employee found." : "We couldn't load the exit case just now. Please try again in a moment."}</p>
        <Button variant="outline" onClick={() => navigate(STEPS.find((s) => s.slice === slice)!.path)}>Back to the list</Button>
      </div>
    );
  }

  // The tabs show what is on screen now, not only what was last saved.
  const live = { ...(xcase ?? {}), [slice]: sliceData } as Partial<ExitCase>;
  const at = steps.findIndex((s) => s.slice === slice);
  const next = at >= 0 ? steps[at + 1] : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-4">
      <Card>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-section text-foreground">{header.employeeName || empNo}</div>
            <div className="text-caption text-muted-foreground">{[header.designation, header.department, empNo].filter(Boolean).join(" · ")}</div>
            <div className="text-caption text-muted-foreground">{header.lastWorkingDay ? `Last working day ${day(header.lastWorkingDay)}` : "Last working day not set"}</div>
          </div>
          {xcase && <Badge variant="secondary">{xcase.status}</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => leave(STEPS.find((s) => s.slice === slice)!.path)}>All exits</Button>
          {xcase && <ReminderButton entityType="ExitCase" entityId={empNo} title={`${SLICE_TITLE[slice]}: ${header.employeeName || empNo}`} />}
        </div>
      </Card>

      <nav ref={bar} aria-label="Exit steps" className="flex gap-2 overflow-x-auto pb-1">
        {steps.map((s) => {
          const p = progress(live, s.slice);
          const here = s.slice === slice;
          return (
            <button key={s.slice} type="button" aria-current={here ? "step" : undefined} onClick={() => !here && leave(`${s.path}?emp=${encodeURIComponent(empNo)}`)}
              className={`shrink-0 rounded-card border px-3 py-2 text-left sm:flex-1 ${here ? "border-primary bg-primary/5" : "border-border bg-card"}`}>
              <span className="flex items-center gap-1.5 text-label font-semibold text-foreground">{p.done && <Check className="h-3.5 w-3.5 text-good" />}{s.label}</span>
              <span className="block whitespace-nowrap text-caption text-muted-foreground">{p.text}</span>
            </button>
          );
        })}
      </nav>

      <Fold title="Exit details" note={[header.dateOfJoining && `Joined ${day(header.dateOfJoining)}`, header.reason].filter(Boolean).join(" · ") || "Dates and reason"}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Last working day"><DatePicker value={header.lastWorkingDay || null} onChange={(v) => changeHead({ lastWorkingDay: v ?? "" })} size="sm" className="w-full" /></Field>
          <Field label="Reason for leaving"><Input value={header.reason} onChange={(e) => changeHead({ reason: e.target.value })} /></Field>
          <Field label="Date of joining"><DatePicker value={header.dateOfJoining || null} onChange={(v) => changeHead({ dateOfJoining: v ?? "" })} size="sm" className="w-full" /></Field>
          <Field label="Designation"><Input value={header.designation} onChange={(e) => changeHead({ designation: e.target.value })} /></Field>
          <Field label="Department"><Input value={header.department} onChange={(e) => changeHead({ department: e.target.value })} /></Field>
          <Field label="Name on the forms"><Input value={header.employeeName} onChange={(e) => changeHead({ employeeName: e.target.value })} /></Field>
        </div>
      </Fold>
      {!header.lastWorkingDay && slice === "checklist" && (
        <Field label="Set the last working day"><DatePicker value={null} onChange={(v) => changeHead({ lastWorkingDay: v ?? "" })} size="sm" className="w-full" /></Field>
      )}

      {slice === "checklist" && <ChecklistForm value={sliceData} onChange={change} live={live} held={held} />}
      {slice === "handover" && <HandoverForm value={sliceData} onChange={change} />}
      {slice === "noDues" && <NoDuesForm value={sliceData} onChange={change} held={held} />}
      {slice === "settlement" && <SettlementForm value={sliceData} onChange={change} empNo={empNo} />}
      {slice === "exitInterview" && <InterviewForm value={sliceData} onChange={change} onSend={xcase ? () => setSending(true) : undefined} />}

      <div className="flex flex-wrap items-center gap-2">
        <DownloadPdfButton
          filename={`${slice}-${empNo}`}
          label={`${SLICE_TITLE[slice]} PDF`}
          html={() => DOC_BUILDER[slice]({ employeeId: empNo, ...header, [slice]: sliceData })}
        />
        {xcase && <span className="text-caption text-muted-foreground">Last saved {new Date(xcase.updatedAt).toLocaleString("en-GB")}</span>}
      </div>

      <div className="sticky bottom-0 z-10 flex items-center gap-3 rounded-card border border-border bg-card p-3 shadow-raised">
        <span className="min-w-0 flex-1 text-caption text-muted-foreground">{dirty ? "Not saved yet" : xcase ? "Saved" : "Save to open the exit"}</span>
        <Button write onClick={save} disabled={busy || (!!xcase && !dirty)}>{busy ? "Saving..." : "Save"}</Button>
        {next && xcase && !dirty && <Button variant="outline" onClick={() => leave(`${next.path}?emp=${encodeURIComponent(empNo)}`)}>Next: {next.label}</Button>}
      </div>

      {sending && <SendInterview empNo={empNo} onClose={() => setSending(false)} />}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-1"><Label className="text-caption">{label}</Label>{children}</div>;
}

function SendInterview({ empNo, onClose }: { empNo: string; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const send = async (to?: string) => {
    setBusy(true);
    try {
      const r = await exitApi.sendInterviewToken(empNo, to);
      if (!r.success) { notify.error(r.message || "We couldn't create the link just now. Please try again."); return; }
      setLink(r.url);
      const copied = await navigator.clipboard?.writeText(r.url).then(() => true).catch(() => false);
      notify.success(r.emailed ? "Sent to the employee." : to ? "The email did not go. Share the link below." : copied ? "Link copied." : "Link made.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader><DialogTitle>Let the employee answer</DialogTitle></DialogHeader>
        <Field label="Their personal email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
        {link && <Field label="Link (works for 30 days)"><Input readOnly value={link} onFocus={(e) => e.target.select()} /></Field>}
        <DialogFooter>
          <Button write variant="outline" disabled={busy} onClick={() => send()}>Copy link</Button>
          <Button write disabled={busy || !/.+@.+\..+/.test(email.trim())} onClick={() => send(email.trim())}>{busy ? "Sending..." : "Email it"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── checklist ────────────────────────────────────────────────────────────── */
// Slice shape: { items: Row[], approvals: {...} }. A bare array is the legacy shape (activities only).
function ChecklistForm({ value, onChange, live, held }: { value: unknown; onChange: (v: unknown) => void; live: Partial<ExitCase>; held: Held[] }) {
  const obj: Obj = Array.isArray(value) ? { items: value } : asObj(value);
  const rows = useMemo(() => {
    const saved = asList<Row>(obj.items);
    return CHECKLIST_ACTIVITIES.map((a) => {
      const hit = saved.find((r) => r.activity === a.activity);
      return { activity: a.activity, owner: a.owner, done: !!hit?.done, remarks: String(hit?.remarks ?? "") };
    });
  }, [obj.items]);
  const [noting, setNoting] = useState<string | null>(null);
  const set = (i: number, patch: Partial<Row>) => onChange({ ...obj, items: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  // What the other steps already show, so nothing has to be remembered.
  const known: Record<string, string> = {
    "Exit interview completed": progress(live, "exitInterview").done ? "The interview is recorded" : "",
    "No dues clearance completed": progress(live, "noDues").text !== "Not started" ? `No Dues: ${progress(live, "noDues").text}` : "",
    "Company assets returned": held.length ? `${held.length} still with them` : "",
    "Full and final settlement processed (wages due within 2 working days of exit)": progress(live, "settlement").done ? "The amount is recorded" : "",
  };
  return (
    <>
      <Card title="To do before they leave" aside={<span className="text-caption text-muted-foreground">{rows.filter((r) => r.done).length} of {rows.length} done</span>}>
        <ul className="divide-y divide-border">
          {rows.map((r, i) => (
            <li key={r.activity} className="py-2">
              <Tick label={r.activity} on={r.done} onToggle={() => set(i, { done: !r.done })} hint={[r.owner, known[r.activity]].filter(Boolean).join(" · ")} />
              {r.remarks || noting === r.activity
                ? <Input aria-label={`Note on ${r.activity}`} autoFocus={noting === r.activity} value={r.remarks} onChange={(e) => set(i, { remarks: e.target.value })} onBlur={() => setNoting(null)} placeholder="Note" className="ml-9 mt-1 w-[calc(100%-2.25rem)]" />
                : <button type="button" onClick={() => setNoting(r.activity)} className="ml-9 min-h-8 text-caption text-primary">Add note</button>}
            </li>
          ))}
        </ul>
        <HeldAssets held={held} />
      </Card>
      <ApprovalRows title="Approvals" rows={CHECKLIST_APPROVERS} value={obj.approvals} onChange={(v) => onChange({ ...obj, approvals: v })} />
    </>
  );
}

/* ── handover ─────────────────────────────────────────────────────────────── */
const HANDOVER_SECTIONS = [
  { key: "projects", label: "Projects", one: "project", cols: ["Project", "Location", "Status", "Pending work", "Handed over to", "Remarks"] },
  { key: "tasks", label: "Tasks and responsibilities", one: "task", cols: ["Task", "Status", "Handed over to", "Remarks"] },
  { key: "documents", label: "Documents", one: "document", cols: ["Document", "Submitted to", "Remarks"] },
  { key: "access", label: "Systems and access", one: "system", cols: ["System", "User ID", "Transferred to", "Remarks"] },
];
function HandoverForm({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const data = asObj(value);
  const setSection = (k: string, rows: Row[]) => onChange({ ...data, [k]: rows });
  return (
    <>
      {HANDOVER_SECTIONS.map((s) => {
        const rows = asList<Row>(data[s.key]);
        return (
          <Card key={s.key} title={s.label} aside={rows.length ? <span className="text-caption text-muted-foreground">{rows.length}</span> : undefined}>
            {rows.map((r, i) => (
              <div key={i} className="space-y-2 rounded-field border border-border p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  {s.cols.map((c, ci) => (
                    <Input key={ci} aria-label={`${s.label} ${i + 1}: ${c}`} placeholder={c} value={String(r[`c${ci}`] ?? "")}
                      onChange={(e) => setSection(s.key, rows.map((rr, j) => (j === i ? { ...rr, [`c${ci}`]: e.target.value } : rr)))} />
                  ))}
                </div>
                <Button write type="button" variant="ghost" size="sm" className="text-crit" onClick={() => setSection(s.key, rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /> Remove</Button>
              </div>
            ))}
            <Button write type="button" variant="outline" size="sm" className="w-full" onClick={() => setSection(s.key, [...rows, Object.fromEntries(s.cols.map((_, i) => [`c${i}`, ""]))])}>
              <Plus className="h-4 w-4" /> Add {s.one}
            </Button>
          </Card>
        );
      })}
      <Card title="Pending issues and notes">
        <textarea aria-label="Pending issues and notes" value={String(data.notes ?? "")} onChange={(e) => onChange({ ...data, notes: e.target.value })} rows={3} className={AREA} />
      </Card>
      <ApprovalRows title="Declaration and approval" rows={HANDOVER_APPROVERS} value={data.approvals} onChange={(v) => onChange({ ...data, approvals: v })} />
    </>
  );
}

/* ── no dues ──────────────────────────────────────────────────────────────── */
function NoDuesForm({ value, onChange, held }: { value: unknown; onChange: (v: unknown) => void; held: Held[] }) {
  const data = asObj(value);
  const dept = asObj(data.departments) as Record<string, Row>;
  const assets = asObj(data.assets) as Record<string, Row>;
  const finance = asObj(data.finance) as Record<string, Row>;
  const patch = (section: string, key: string, p: Partial<Row>) => {
    const cur = asObj(data[section]) as Record<string, Row>;
    onChange({ ...data, [section]: { ...cur, [key]: { ...(cur[key] ?? {}), ...p } } });
  };
  const officeUse = asObj(data.officeUse) as Record<string, boolean>;
  const returned = NODUES_ASSETS.filter((a) => assets[a]?.returned || assets[a]?.na).length;
  return (
    <>
      <Card title="Department clearance">
        {NODUES_DEPTS.map((d) => (
          <div key={d} className="space-y-2 border-b border-border pb-3 last:border-0 last:pb-0">
            <Tick label={d} on={!!dept[d]?.cleared} onToggle={() => patch("departments", d, { cleared: !dept[d]?.cleared })} />
            <div className="grid gap-2 pl-9 sm:grid-cols-2">
              <Input aria-label={`${d} signed by`} value={String(dept[d]?.signatory ?? "")} onChange={(e) => patch("departments", d, { signatory: e.target.value })} placeholder="Signed by" />
              <Input aria-label={`${d} remarks`} value={String(dept[d]?.remarks ?? "")} onChange={(e) => patch("departments", d, { remarks: e.target.value })} placeholder="Remarks" />
            </div>
          </div>
        ))}
      </Card>
      <Card title="Items returned" aside={<span className="text-caption text-muted-foreground">{returned} of {NODUES_ASSETS.length}</span>}>
        <HeldAssets held={held} />
        <ul className="divide-y divide-border">
          {NODUES_ASSETS.map((a) => {
            const state = assets[a]?.returned ? "Returned" : assets[a]?.na ? "Not issued" : "";
            const withThem = held.some((h) => ASSET_ITEM[h.category] === a);
            return (
              <li key={a} className="space-y-1.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body text-foreground">{a}{withThem && <span className="ml-2 text-caption text-warn">in register</span>}</span>
                  <div className="w-52">
                    <Choices columns={2} label={a} options={["Returned", "Not issued"]} picked={state ? [state] : []}
                      onPick={(v) => patch("assets", a, { returned: v === "Returned" && state !== v, na: v === "Not issued" && state !== v })} />
                  </div>
                </div>
                {(state === "Returned" || assets[a]?.remarks) && <Input aria-label={`${a} remarks`} value={String(assets[a]?.remarks ?? "")} onChange={(e) => patch("assets", a, { remarks: e.target.value })} placeholder="Remarks (condition, number)" />}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Finance clearance">
        <div className="grid gap-3 sm:grid-cols-2">
          {NODUES_FINANCE.map((f) => (
            <Field key={f} label={f}><Input aria-label={f} value={String(finance[f]?.status ?? "")} onChange={(e) => patch("finance", f, { status: e.target.value })} placeholder="Amount or status" /></Field>
          ))}
        </div>
      </Card>
      <Card title="Office use">
        {NODUES_OFFICE_USE.map((o) => (
          <Tick key={o} label={o} on={!!officeUse[o]} onToggle={() => onChange({ ...data, officeUse: { ...officeUse, [o]: !officeUse[o] } })} />
        ))}
      </Card>
      <ApprovalRows title="Declaration and approval" rows={NODUES_APPROVERS} value={data.approvals} onChange={(v) => onChange({ ...data, approvals: v })} />
    </>
  );
}

/* ── settlement ───────────────────────────────────────────────────────────── */
function SettlementForm({ value, onChange, empNo }: { value: unknown; onChange: (v: unknown) => void; empNo: string }) {
  const data = asObj(value);
  const lines = asObj(data.lines) as Record<string, Row>;
  const clearance = asObj(data.deptClearance) as Record<string, Row>;
  const [suggesting, setSuggesting] = useState(false);
  const setLine = (k: string, amount: string) => onChange({ ...data, lines: { ...lines, [k]: { amount } } });
  const setField = (k: string, v: string) => onChange({ ...data, [k]: v });
  const setClearance = (d: string, p: Partial<Row>) => onChange({ ...data, deptClearance: { ...clearance, [d]: { ...(clearance[d] ?? {}), ...p } } });

  const autoFill = async () => {
    setSuggesting(true);
    try {
      const r = await exitApi.settlementSuggestion(empNo);
      if (!r.success || !r.data) { notify.error(r.message || "We couldn't compute the figures just now. Please try again."); return; }
      const merged = { ...lines };
      for (const [k, v] of Object.entries(r.data.lines)) merged[k] = { amount: String(v) };
      onChange({ ...data, lines: merged, suggestionBasis: r.data.basis });
      notify.success("Filled from salary, attendance and leave records. Check before saving.");
    } catch (e) {
      notify.error((e as { message?: string })?.message || "Could not reach the server.");
    } finally {
      setSuggesting(false);
    }
  };

  const totalA = SETTLEMENT_EARNINGS.reduce((n, l) => n + toNum(lines[l]?.amount), 0);
  const totalB = SETTLEMENT_DEDUCTIONS.reduce((n, l) => n + toNum(lines[l]?.amount), 0);
  const net = totalA - totalB;
  const basis = asList<string>(data.suggestionBasis);

  const money = (title: string, keys: string[], total: number) => (
    <Card title={title} aside={<span className="text-body font-semibold tabular text-foreground">₹{inr(total)}</span>}>
      {keys.map((l) => (
        <label key={l} className="flex items-center gap-3">
          <span className="flex-1 text-body text-foreground">{l}</span>
          <Input value={String(lines[l]?.amount ?? "")} onChange={(e) => setLine(l, e.target.value)} inputMode="decimal" placeholder="0" className="w-32 text-right tabular" />
        </label>
      ))}
    </Card>
  );

  return (
    <>
      <Card>
        <Button write type="button" variant="outline" className="w-full" onClick={autoFill} disabled={suggesting}>{suggesting ? "Working out..." : "Fill from records"}</Button>
        {basis.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-caption text-muted-foreground">{basis.map((b, i) => <li key={i}>{b}</li>)}</ul>}
        <Field label="Date of resignation"><DatePicker value={(data.resignationDate as string) || null} onChange={(v) => setField("resignationDate", v ?? "")} size="sm" className="w-full" /></Field>
      </Card>
      {money("Earnings", SETTLEMENT_EARNINGS, totalA)}
      {money("Deductions", SETTLEMENT_DEDUCTIONS, totalB)}
      <Card title="To pay">
        <div className="text-center">
          <div className={`text-metric ${net < 0 ? "text-crit" : ""}`}>₹{inr(net)}</div>
          <div className="text-caption text-muted-foreground">Earnings less deductions</div>
        </div>
        <Field label="Net amount agreed">
          <div className="flex gap-2">
            <Input aria-label="Net amount agreed" value={String(data.netPayable ?? "")} onChange={(e) => setField("netPayable", e.target.value)} inputMode="decimal" className="text-right tabular" />
            <Button write type="button" variant="secondary" onClick={() => setField("netPayable", String(net))}>Use this</Button>
          </div>
        </Field>
        <Field label="Mode of payment">
          <Choices label="Mode of payment" options={["Bank transfer", "Cheque", "Cash"]} picked={data.modeOfPayment ? [String(data.modeOfPayment)] : []} onPick={(v) => setField("modeOfPayment", v)} />
        </Field>
      </Card>
      <Fold title="Department clearance" note="For the printed form">
        {NODUES_DEPTS.map((d) => (
          <div key={d} className="space-y-1.5">
            <div className="text-caption font-medium text-foreground">{d}</div>
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label={`${d} status`} value={String(clearance[d]?.status ?? "")} onChange={(e) => setClearance(d, { status: e.target.value })} placeholder="Status" />
              <Input aria-label={`${d} signed by`} value={String(clearance[d]?.signature ?? "")} onChange={(e) => setClearance(d, { signature: e.target.value })} placeholder="Signed by" />
            </div>
          </div>
        ))}
      </Fold>
      <ApprovalRows title="Declaration and approval" rows={SETTLEMENT_APPROVERS} value={data.approvals} onChange={(v) => onChange({ ...data, approvals: v })} />
    </>
  );
}

/* ── exit interview ───────────────────────────────────────────────────────── */
function InterviewForm({ value, onChange, onSend }: { value: unknown; onChange: (v: unknown) => void; onSend?: () => void }) {
  const data = asObj(value);
  const set = (k: string, v: string) => onChange({ ...data, [k]: v });
  return (
    <>
      <Card>
        {data.submittedBy === "employee"
          ? <p className="text-body text-good">Answered by the employee on {day(String(data.submittedAt ?? ""))}.</p>
          : <div className="flex justify-end"><Hint>The employee can answer on their own phone, or you can record it here.</Hint></div>}
        {onSend
          ? <Button write variant="outline" className="w-full" onClick={onSend}>Send to employee</Button>
          : <p className="text-caption text-muted-foreground">Save once to send them the link.</p>}
      </Card>
      <InterviewQuestions value={data} onChange={onChange} />
      <Card title="For HR">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Interview date"><DatePicker value={(data.interviewDate as string) || null} onChange={(v) => set("interviewDate", v ?? "")} size="sm" className="w-full" /></Field>
          <Field label="Conducted by"><Input value={String(data.conductedBy ?? "")} onChange={(e) => set("conductedBy", e.target.value)} /></Field>
          <Field label="Reporting manager"><Input value={String(data.reportingManager ?? "")} onChange={(e) => set("reportingManager", e.target.value)} /></Field>
        </div>
        <Field label="HR remarks"><textarea aria-label="HR remarks" value={String(data.hrRemarks ?? "")} onChange={(e) => set("hrRemarks", e.target.value)} rows={2} className={AREA} /></Field>
      </Card>
    </>
  );
}
