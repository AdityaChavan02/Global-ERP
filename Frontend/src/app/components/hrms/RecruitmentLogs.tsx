import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";

import PageContainer from "../shell/PageContainer";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import SubmissionDetailDrawer from "../recruitment/SubmissionDetailDrawer";
import { EmployeeDocumentPreviewDrawer } from "./EmployeeDocumentPreviewDrawer";
import OfferLetterForm from "../OfferLetterForm";
import { recruitmentApi, FormSubmissionLogRow } from "../../services/recruitmentApi";
import { getOfferLetters, createOfferLetter, OfferLetterData } from "../../services/adminApi";

type LogTab = "forms" | "applications" | "feedback" | "offers";

const TABS: { id: LogTab; label: string }[] = [
  { id: "forms", label: "Forms log" },
  { id: "applications", label: "Applications" },
  { id: "feedback", label: "Feedback" },
  { id: "offers", label: "Offer Letters" },
];

const formLabel = (t: string) => (t === "interview_application" ? "Application" : "Feedback");
const formStatusVariant = (s: string) =>
  s === "Submitted" ? "success" : s === "Opened" ? "warning" : s === "Expired" ? "critical" : "secondary";
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : "-");

/** Every recruitment form, application, feedback and offer letter in one
 *  place - searchable, filterable, each row opening a right-side detail /
 *  preview drawer. Moved out of the Recruitment Tracker, which is now just
 *  Roles. */
export default function RecruitmentLogs() {
  const [tab, setTab] = useState<LogTab>("forms");
  const [search, setSearch] = useState("");

  return (
    <PageContainer title="Recruitment Forms & Logs">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 border-b border-border">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`-mb-px px-1 py-2.5 text-label border-b-2 transition-colors ${
                  tab === t.id
                    ? "border-foreground text-foreground"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative w-full max-w-xs">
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
        ) : (
          <FormsTable
            search={search}
            filter={tab === "applications" ? "interview_application" : tab === "feedback" ? "interview_feedback" : "All"}
            showTypeFilter={tab === "forms"}
          />
        )}
      </div>
    </PageContainer>
  );
}

/* ── forms / applications / feedback ─────────────────────────────────────── */

function FormsTable({ search, filter, showTypeFilter }: { search: string; filter: string; showTypeFilter: boolean }) {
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
        {showTypeFilter && (
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-8 w-40 text-caption"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All forms</SelectItem>
              <SelectItem value="interview_application">Applications</SelectItem>
              <SelectItem value="interview_feedback">Feedback</SelectItem>
            </SelectContent>
          </Select>
        )}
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

      <div className="overflow-x-auto">
        <table className="w-full text-caption">
          <thead>
            <tr className="bg-muted/60 text-overline text-muted-foreground">
              <th className="px-3 py-2 text-left font-medium">Form</th>
              <th className="px-3 py-2 text-left font-medium">Candidate</th>
              <th className="px-3 py-2 text-left font-medium">Sent to</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="px-3 py-2 text-left font-medium">Sent</th>
              <th className="px-3 py-2 text-left font-medium">Submitted</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Loading...</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">No forms match.</td></tr>
            ) : (
              shown.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setOpenId(r.id)}
                  className="cursor-pointer border-t border-border transition-colors hover:bg-muted/40"
                >
                  <td className="px-3 py-2">{formLabel(r.formType)}{r.roundNumber ? ` · Round ${r.roundNumber}` : ""}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-foreground">{r.candidateName}</span>
                      <Badge variant="outline">{r.positionTitle}</Badge>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{r.recipientName || r.recipientEmail}</td>
                  <td className="px-3 py-2"><Badge variant={formStatusVariant(r.status)}>{r.status}</Badge></td>
                  <td className="px-3 py-2 tabular text-muted-foreground">{fmtDate(r.sentAt)}</td>
                  <td className="px-3 py-2 tabular text-muted-foreground">{fmtDate(r.submittedAt)}</td>
                  <td className="px-3 py-2 text-muted-foreground"><ArrowRight className="h-3.5 w-3.5" /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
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
        <Button size="sm" onClick={() => setFormOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Create offer letter
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-caption">
          <thead>
            <tr className="bg-muted/60 text-overline text-muted-foreground">
              <th className="px-3 py-2 text-left font-medium">Candidate</th>
              <th className="px-3 py-2 text-left font-medium">Email</th>
              <th className="px-3 py-2 text-left font-medium">Department</th>
              <th className="px-3 py-2 text-left font-medium">Designation</th>
              <th className="px-3 py-2 text-left font-medium">CTC</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">Loading...</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">No offer letters match.</td></tr>
            ) : (
              shown.map((l) => (
                <tr
                  key={l.id}
                  onClick={() => l.generated_pdf_url && setPreview({ name: l.candidate_name, url: l.generated_pdf_url })}
                  className={`border-t border-border transition-colors hover:bg-muted/40 ${l.generated_pdf_url ? "cursor-pointer" : ""}`}
                >
                  <td className="px-3 py-2 font-medium text-foreground">{l.candidate_name}</td>
                  <td className="px-3 py-2 text-muted-foreground">{l.candidate_email}</td>
                  <td className="px-3 py-2 text-muted-foreground">{l.department}</td>
                  <td className="px-3 py-2 text-muted-foreground">{l.designation}</td>
                  <td className="px-3 py-2 text-muted-foreground">{l.annual_ctc}</td>
                  <td className="px-3 py-2">
                    <Badge variant={l.sent_status ? "success" : "warning"}>{l.sent_status ? "Sent" : "Pending"}</Badge>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{l.generated_pdf_url && <ArrowRight className="h-3.5 w-3.5" />}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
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
