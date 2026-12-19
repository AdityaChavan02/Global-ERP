import { useCallback, useEffect, useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { useSearchParams } from "react-router";
import { ArrowRight, Plus, Search, PenLine, Copy, Check, UserCheck, KeyRound, Mail } from "lucide-react";

import PageContainer from "../shell/PageContainer";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildAgreementDoc } from "../../utils/exitFormDocs";
import SubmissionDetailDrawer from "../recruitment/SubmissionDetailDrawer";
import { EmployeeDocumentPreviewDrawer } from "./EmployeeDocumentPreviewDrawer";
import OfferLetterForm from "../OfferLetterForm";
import { recruitmentApi, FormSubmissionLogRow } from "../../services/recruitmentApi";
import { getOfferLetters, createOfferLetter, OfferLetterData } from "../../services/adminApi";
import { hiringApi, Agreement } from "../../services/hiringApi";
import { request } from "../../services/apiClient";
import { approveOnboardingForm } from "../../services/adminApi";
import { accountAccessApi, AccessEvent } from "../../services/accountAccessApi";
import { getCurrentUser, isCeo, isHr, hasArea } from "../../utils/auth";
import { AssetRegisterSectionWrapper } from "./ITAssetsHrms";

type LogTab = "applications" | "feedback" | "offers" | "appointments" | "assets" | "access";

const BASE_TABS: { id: LogTab; label: string }[] = [
  { id: "applications", label: "Interview Applications" },
  { id: "feedback", label: "Feedback" },
  { id: "offers", label: "Offer Letters" },
  { id: "appointments", label: "Appointment Letters" },
  { id: "assets", label: "Asset Issuance" },
];
const ACCESS_TAB: { id: LogTab; label: string } = { id: "access", label: "Account Access" };

const formLabel = (t: string) => (t === "interview_application" ? "Application" : "Feedback");
const formStatusVariant = (s: string) =>
  s === "Submitted" ? "success" : s === "Opened" ? "warning" : s === "Expired" ? "critical" : "secondary";
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB") : "-");

/** Every interview application, feedback form, offer letter and appointment
 *  (employment agreement) letter in one place - searchable, each row opening
 *  a right-side detail / preview drawer. Moved out of the Recruitment
 *  Tracker, which is now just Roles; Appointment Letters moved in from the
 *  standalone Agreements page. */
export default function RecruitmentLogs() {
  const [params] = useSearchParams();
  // Account Access is a security log - only HR sees the tab at all.
  const tabs = isHr(getCurrentUser()) || hasArea(getCurrentUser(), "access_roles") ? [...BASE_TABS, ACCESS_TAB] : BASE_TABS;
  const tabIds = tabs.map((t) => t.id);
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<LogTab>(
    initialTab && (tabIds as string[]).includes(initialTab) ? (initialTab as LogTab) : "applications",
  );
  const [search, setSearch] = useState("");

  return (
    <PageContainer title="Recruitment Forms & Logs">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex w-full max-w-full items-center gap-4 overflow-x-auto border-b border-border md:w-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`-mb-px shrink-0 whitespace-nowrap px-1 py-2.5 text-label border-b-2 transition-colors max-md:min-h-11 ${
                  tab === t.id
                    ? "border-foreground text-foreground"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative w-full md:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, position, email..."
              className="h-8 pl-8 text-caption"
            />
          </div>
        </div>

        {tab === "offers" ? (
          <OfferLettersTable search={search} />
        ) : tab === "appointments" ? (
          <AppointmentLettersTable search={search} />
        ) : tab === "access" ? (
          <AccountAccessTable search={search} />
        ) : tab === "assets" ? (
          <AssetRegisterSectionWrapper />
        ) : (
          <FormsTable search={search} filter={tab === "applications" ? "interview_application" : "interview_feedback"} />
        )}
      </div>
    </PageContainer>
  );
}

/* ── forms / applications / feedback ─────────────────────────────────────── */

function FormsTable({ search, filter }: { search: string; filter: string }) {
  const [rows, setRows] = useState<FormSubmissionLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState(filter);
  const [statusFilter, setStatusFilter] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);

  // Follow the tab (which drives `filter`) - setState-in-render pattern.
  const [prevFilter, setPrevFilter] = useState(filter);
  if (filter !== prevFilter) {
    setPrevFilter(filter);
    setTypeFilter(filter);
  }

  useEffect(() => {
    let alive = true;
    recruitmentApi.listSubmissions()
      .then((r) => { if (alive && r.success) setRows(r.submissions); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter !== "All" && r.formType !== typeFilter) return false;
      if (statusFilter !== "All" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.candidateName.toLowerCase().includes(q) ||
        r.positionTitle.toLowerCase().includes(q) ||
        (r.recipientName ?? "").toLowerCase().includes(q) ||
        r.recipientEmail.toLowerCase().includes(q)
      );
    });
  }, [rows, search, typeFilter, statusFilter]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-36 text-caption"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">Any status</SelectItem>
            <SelectItem value="Sent">Sent</SelectItem>
            <SelectItem value="Opened">Opened</SelectItem>
            <SelectItem value="Submitted">Submitted</SelectItem>
            <SelectItem value="Expired">Expired</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-caption text-muted-foreground">{shown.length} of {rows.length}</span>
      </div>

      <ul className="space-y-3 md:hidden">
        {loading && <li className="py-8 text-center text-muted-foreground">Loading...</li>}
        {!loading && shown.length === 0 && <li className="rounded-card border border-dashed border-border bg-card px-4 py-10 text-center text-caption text-muted-foreground">No forms match.</li>}
        {!loading && shown.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => setOpenId(r.id)} className="w-full rounded-card border border-border bg-card p-4 text-left shadow-sm active:bg-muted/40">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-body font-semibold text-foreground">{r.candidateName}</div>
                  <div className="truncate text-caption text-muted-foreground">{r.positionTitle}</div>
                </div>
                <Badge variant={formStatusVariant(r.status)} className="shrink-0">{r.status}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-3 text-caption">
                <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">Form</dt><dd className="text-foreground">{formLabel(r.formType)}{r.roundNumber ? ` · Round ${r.roundNumber}` : ""}</dd></div>
                <div className="min-w-0"><dt className="text-caption uppercase tracking-wide text-muted-foreground">Sent to</dt><dd className="truncate text-foreground">{r.recipientName || r.recipientEmail}</dd></div>
                <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">Sent</dt><dd className="text-foreground">{fmtDate(r.sentAt)}</dd></div>
                <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">Submitted</dt><dd className="text-foreground">{fmtDate(r.submittedAt)}</dd></div>
              </dl>
            </button>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <Table className="w-full text-caption">
          <TableHeader>
            <TableRow className="bg-muted/60 text-overline text-muted-foreground">
              <TableHead className="px-3 py-2 text-left font-medium">Form</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Candidate</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Sent to</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Status</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Sent</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Submitted</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : shown.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="px-3 py-10 text-center text-muted-foreground">No forms match.</TableCell></TableRow>
            ) : (
              shown.map((r) => (
                <TableRow
                  key={r.id}
                  onClick={() => setOpenId(r.id)}
                  className="cursor-pointer border-t border-border transition-colors hover:bg-muted/40"
                >
                  <TableCell className="px-3 py-2">{formLabel(r.formType)}{r.roundNumber ? ` · Round ${r.roundNumber}` : ""}</TableCell>
                  <TableCell className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-foreground">{r.candidateName}</span>
                      <Badge variant="outline">{r.positionTitle}</Badge>
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{r.recipientName || r.recipientEmail}</TableCell>
                  <TableCell className="px-3 py-2"><Badge variant={formStatusVariant(r.status)}>{r.status}</Badge></TableCell>
                  <TableCell className="px-3 py-2 tabular text-muted-foreground">{fmtDate(r.sentAt)}</TableCell>
                  <TableCell className="px-3 py-2 tabular text-muted-foreground">{fmtDate(r.submittedAt)}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground"><ArrowRight className="h-3.5 w-3.5" /></TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <SubmissionDetailDrawer submissionId={openId} open={!!openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/* ── offer letters ──────────────────────────────────────────────────────── */

function OfferLettersTable({ search }: { search: string }) {
  const [list, setList] = useState<OfferLetterData[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");
  const [formOpen, setFormOpen] = useState(false);
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);

  const load = async () => {
    try {
      const res = await getOfferLetters();
      if (res.success) setList(res.data);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((l) => {
      const sent = l.sent_status ? "Sent" : "Pending";
      if (statusFilter !== "All" && sent !== statusFilter) return false;
      if (!q) return true;
      return (
        l.candidate_name.toLowerCase().includes(q) ||
        l.candidate_email.toLowerCase().includes(q) ||
        (l.department ?? "").toLowerCase().includes(q) ||
        (l.designation ?? "").toLowerCase().includes(q)
      );
    });
  }, [list, search, statusFilter]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-36 text-caption"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">Any status</SelectItem>
              <SelectItem value="Sent">Sent</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-caption text-muted-foreground">{shown.length} of {list.length}</span>
        </div>
        <Button write size="sm" onClick={() => setFormOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Create offer letter
        </Button>
      </div>

      <div className="overflow-x-auto">
        <Table className="w-full text-caption">
          <TableHeader>
            <TableRow className="bg-muted/60 text-overline text-muted-foreground">
              <TableHead className="px-3 py-2 text-left font-medium">Candidate</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Email</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Department</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Designation</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">CTC</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Status</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : shown.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="px-3 py-10 text-center text-muted-foreground">No offer letters match.</TableCell></TableRow>
            ) : (
              shown.map((l) => (
                <TableRow
                  key={l.id}
                  onClick={() => l.generated_pdf_url && setPreview({ name: l.candidate_name, url: l.generated_pdf_url })}
                  className={`border-t border-border transition-colors hover:bg-muted/40 ${l.generated_pdf_url ? "cursor-pointer" : ""}`}
                >
                  <TableCell className="px-3 py-2 font-medium text-foreground">{l.candidate_name}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{l.candidate_email}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{l.department}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{l.designation}</TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{l.annual_ctc}</TableCell>
                  <TableCell className="px-3 py-2">
                    <Badge variant={l.sent_status ? "success" : "warning"}>{l.sent_status ? "Sent" : "Pending"}</Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{l.generated_pdf_url && <ArrowRight className="h-3.5 w-3.5" />}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <EmployeeDocumentPreviewDrawer
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview ? `Offer letter - ${preview.name}` : "Offer letter"}
        docs={preview ? [{ label: preview.name, url: preview.url }] : []}
      />

      {formOpen && (
        <OfferLetterForm
          onClose={() => setFormOpen(false)}
          onSubmit={async (data) => {
            try {
              const res = await createOfferLetter({
                candidate_name: data.name,
                candidate_email: data.email,
                department: data.department,
                designation: data.designation,
                annual_ctc: data.employmentType === "fulltime" ? String(data.ctc) : String(data.monthlyGrossFee),
                joining_date: data.doj,
              });
              if (res.success) { setFormOpen(false); load(); }
            } catch { /* the form shows its own error */ }
          }}
        />
      )}
    </div>
  );
}

/* ── appointment letters (employment agreements) ─────────────────────────── */
// Moved in from the standalone Agreements page. HR routes one from the
// Onboarding tab after approving a candidate; the CEO signs, the candidate
// countersigns, then HR registers the new hire in the Employee Master.

const AGREEMENT_STATUS_VARIANT: Record<string, "secondary" | "warning" | "success" | "default"> = {
  HrApproved: "warning", CeoSigned: "default", CandidateSigned: "success", Completed: "success", Cancelled: "secondary",
};
const AGREEMENT_STATUS_LABEL: Record<string, string> = {
  HrApproved: "Awaiting CEO", CeoSigned: "Awaiting candidate", CandidateSigned: "Signed by both",
  Completed: "Registered", Cancelled: "Cancelled",
};

function AppointmentLettersTable({ search }: { search: string }) {
  const ceo = isCeo(getCurrentUser());
  const [rows, setRows] = useState<Agreement[] | null>(null);
  const [signId, setSignId] = useState<string | null>(null);
  const [registerFor, setRegisterFor] = useState<Agreement | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const loading = rows === null;

  const load = useCallback(() => {
    hiringApi.listAgreements()
      .then((r) => { if (r.success) setRows(r.data); })
      .catch(() => setRows((prev) => prev ?? []));
  }, []);

  useEffect(() => { load(); }, [load]);

  const shown = (rows ?? []).filter((a) =>
    !search.trim() || `${a.candidateName} ${a.candidateEmail} ${a.designation}`.toLowerCase().includes(search.toLowerCase()),
  );

  const copyLink = async (a: Agreement) => {
    if (!a.candidateToken) { notify.error("No signing link yet."); return; }
    const url = `${window.location.origin}/agreement/${a.candidateToken}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(a.id);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <Table className="w-full text-caption">
          <TableHeader>
            <TableRow className="bg-muted/60 text-overline text-muted-foreground">
              <TableHead className="px-3 py-2 text-left font-medium">Candidate</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Role</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Joining</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Status</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Signatures</TableHead>
              <TableHead className="px-3 py-2 text-right font-medium">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">Loading.</TableCell></TableRow>
            ) : shown.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">No appointment letters yet. HR routes one from the Onboarding tab after approving a candidate.</TableCell></TableRow>
            ) : shown.map((a) => (
              <TableRow key={a.id} className="border-t border-border">
                <TableCell className="px-3 py-2">
                  <div className="text-label text-foreground">{a.candidateName}</div>
                  <div className="text-caption text-muted-foreground">{a.candidateEmail}</div>
                </TableCell>
                <TableCell className="px-3 py-2 text-muted-foreground">{a.designation || "-"}{a.department ? ` / ${a.department}` : ""}</TableCell>
                <TableCell className="px-3 py-2 text-muted-foreground tabular">{a.joiningDate || "-"}</TableCell>
                <TableCell className="px-3 py-2"><Badge variant={AGREEMENT_STATUS_VARIANT[a.status] ?? "secondary"}>{AGREEMENT_STATUS_LABEL[a.status] ?? a.status}</Badge></TableCell>
                <TableCell className="px-3 py-2 text-caption text-muted-foreground">
                  {a.ceoSignedAt && <div>CEO: {a.ceoSignatureName}</div>}
                  {a.candidateSignedAt && <div>Candidate: {a.candidateSignatureName}</div>}
                  {!a.ceoSignedAt && "-"}
                </TableCell>
                <TableCell className="px-3 py-2">
                  <div className="flex items-center justify-end gap-2">
                    <DownloadPdfButton
                      filename={`employment-agreement-${a.candidateName.replace(/\s+/g, "-")}`}
                      label="PDF"
                      variant="ghost"
                      html={() => buildAgreementDoc(a as unknown as Record<string, unknown>)}
                    />
                    {ceo && a.status === "HrApproved" && (
                      <Button write size="sm" onClick={() => setSignId(a.id)}><PenLine className="w-3.5 h-3.5" /> Sign</Button>
                    )}
                    {a.status === "CeoSigned" && (
                      <Button size="sm" variant="ghost" onClick={() => copyLink(a)}>
                        {copied === a.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied === a.id ? "Copied" : "Copy signing link"}
                      </Button>
                    )}
                    {a.status === "CandidateSigned" && !ceo && (
                      <Button write size="sm" variant="secondary" onClick={() => setRegisterFor(a)}>
                        <UserCheck className="w-3.5 h-3.5" /> Register in master
                      </Button>
                    )}
                    {a.status === "Completed" && <span className="text-caption text-good">Registered</span>}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {signId && <CeoSignDialog agreementId={signId} onClose={() => setSignId(null)} onSigned={() => { setSignId(null); load(); }} />}
      {registerFor && <RegisterDialog agreement={registerFor} onClose={() => setRegisterFor(null)} onDone={() => { setRegisterFor(null); load(); }} />}
    </div>
  );
}

function CeoSignDialog({ agreementId, onClose, onSigned }: { agreementId: string; onClose: () => void; onSigned: () => void }) {
  const [name, setName] = useState(getCurrentUser()?.name ?? "");
  const [busy, setBusy] = useState(false);
  const sign = async () => {
    if (!name.trim()) { notify.error("Type your full name to sign."); return; }
    setBusy(true);
    try {
      const r = await hiringApi.ceoSign(agreementId, name.trim());
      if (r.success) { notify.success("Agreement signed. The candidate has been emailed the signing link."); onSigned(); }
      else notify.error(r.message || "We couldn't sign that just now. Please try again.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered elevated>
        <DialogHeader><DialogTitle>Sign the employment agreement</DialogTitle></DialogHeader>
        <p className="text-caption text-muted-foreground">Your typed name is your signature and is recorded with a timestamp. The candidate is then emailed the agreement to countersign.</p>
        <div className="space-y-1 mt-3">
          <Label className="text-caption">Full name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={sign} disabled={busy}>{busy ? "Signing." : "Sign"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const ROLES: [string, string][] = [["JUNIOR", "Junior"], ["TEAM_LEADER", "Manager"], ["SENIOR_MANAGER", "Senior"]];

function RegisterDialog({ agreement, onClose, onDone }: { agreement: Agreement; onClose: () => void; onDone: () => void }) {
  const [empNo, setEmpNo] = useState("");
  const [role, setRole] = useState("JUNIOR");
  const [busy, setBusy] = useState(false);
  // The next free number is filled in; HR can type another.
  useEffect(() => { request<{ data: { empno: string } }>("/employees/next-empno").then((r) => setEmpNo((v) => v || r.data.empno)).catch(() => undefined); }, []);
  const register = async () => {
    if (!empNo.trim()) { notify.error("Enter an employee number."); return; }
    setBusy(true);
    try {
      const r = await approveOnboardingForm(agreement.onboardingId, empNo.trim(), {
        systemRole: role || undefined,
        loginEmail: agreement.candidateEmail,
      });
      notify.success(`Registered as ${empNo}.${r.login ? ` Login ${r.login.email} created.` : ""}`);
      onDone();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't register the employee just now. Please try again.");
    } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered elevated>
        <DialogHeader><DialogTitle>Register {agreement.candidateName}</DialogTitle></DialogHeader>
        <p className="text-caption text-muted-foreground">
          Both signatures are in. This creates the Master Employee record and the login (released on the joining date).
        </p>
        <div className="space-y-3 mt-3">
          <div className="space-y-1">
            <Label className="text-caption">Employee number</Label>
            <Input value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder="e.g. EMP_ELEC_07" autoFocus />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">System role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{ROLES.map(([r, label]) => <SelectItem key={r} value={r}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={register} disabled={busy}>{busy ? "Registering." : "Register and create login"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── account access log ──────────────────────────────────────────────────── */
// HR-visible audit trail for every credential event: HR sending a new
// login's first password, a self-service forgot-password request, or a
// System Admin forcing a reset. Never a password or reset code - see
// accountAccess.service.ts.

const ACCESS_TYPE_LABEL: Record<string, string> = {
  LOGIN_DETAILS_SENT: "Login details sent",
  FORGOT_PASSWORD_REQUESTED: "Forgot-password request",
  ADMIN_FORCE_RESET: "Forced reset (System Admin)",
};
const ACCESS_TYPE_ICON: Record<string, typeof Mail> = {
  LOGIN_DETAILS_SENT: Mail,
  FORGOT_PASSWORD_REQUESTED: KeyRound,
  ADMIN_FORCE_RESET: KeyRound,
};

function AccountAccessTable({ search }: { search: string }) {
  const [rows, setRows] = useState<AccessEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    accountAccessApi.listLog()
      .then((r) => { if (alive && r.success) setRows(r.data); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.name.toLowerCase().includes(q) || r.empno.toLowerCase().includes(q) || r.sentToEmail.toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <Table className="w-full text-caption">
          <TableHeader>
            <TableRow className="bg-muted/60 text-overline text-muted-foreground">
              <TableHead className="px-3 py-2 text-left font-medium">Event</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Employee</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Sent to</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Initiated by</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">When</TableHead>
              <TableHead className="px-3 py-2 text-left font-medium">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : shown.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">No credential events match.</TableCell></TableRow>
            ) : (
              shown.map((r) => {
                const Icon = ACCESS_TYPE_ICON[r.type] ?? KeyRound;
                return (
                  <TableRow key={r.id} className="border-t border-border">
                    <TableCell className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-foreground">
                        <Icon className="h-3.5 w-3.5 text-muted-foreground" /> {ACCESS_TYPE_LABEL[r.type] ?? r.type}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-2">
                      <div className="text-foreground">{r.name}</div>
                      <div className="text-muted-foreground">{r.empno}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2 text-muted-foreground">{r.sentToEmail}</TableCell>
                    <TableCell className="px-3 py-2 text-muted-foreground">{r.initiatedByEmpno ?? "Self-service"}</TableCell>
                    <TableCell className="px-3 py-2 tabular text-muted-foreground">{fmtDate(r.createdAt)}</TableCell>
                    <TableCell className="px-3 py-2">
                      {r.type === "FORGOT_PASSWORD_REQUESTED" ? (
                        r.completedAt ? (
                          <Badge variant="success">Completed</Badge>
                        ) : r.expired ? (
                          <Badge variant="critical">Expired, unused</Badge>
                        ) : (
                          <Badge variant="warning">Awaiting code</Badge>
                        )
                      ) : (
                        <Badge variant="secondary">Sent</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
