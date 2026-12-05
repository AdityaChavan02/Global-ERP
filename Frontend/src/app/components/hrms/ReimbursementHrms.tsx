import { FileText } from "lucide-react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { DownloadMenu } from "../ui/download-menu";
import { SentActions } from "../ui/sent-actions";
import { useIsMobile } from "../ui/use-mobile";
import Loader from "../ui/loader";
import { RowActions } from "../ui/row-actions";
import { FormEvent, useEffect, useRef, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Combobox } from "../ui/combobox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import {
  hrmsApi,
  Reimbursement,
  ReimbursementBillTo,
  ReimbursementExpenseCategory,
  ReimbursementStatus,
  REIMBURSEMENT_EXPENSE_CATEGORY_LABELS,
  SeniorManagementApprover,
} from "../../services/hrmsApi";
import { renderCompanyDoc, exportPagesToPdf, uploadCompanyDoc, downloadBlob } from "../../lib/docTemplates";
import type { ReimbursementSheetData } from "../../lib/docTemplates/reimbursementExpenseSheet";
import { getCurrentUser, isHr, isAdmin, worksFor } from "../../utils/auth";
import { useMyHrPortal } from "../../hooks/useMyHrPortal";
import ReminderButton from "../reminders/ReminderButton";
import { FilePreviews } from "../ui/file-previews";

const BILL_TO_LABELS: Record<ReimbursementBillTo, string> = { PROJECT: "Project", OFFICE: "Office", MISC: "Miscellaneous" };

type StatusVariant = "secondary" | "warning" | "success" | "critical";
const STATUS_VARIANTS: Record<ReimbursementStatus, StatusVariant> = {
  PENDING_APPROVAL: "warning",
  APPROVED: "success",
  REJECTED: "critical",
};

const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB");
const fmtRupee = (n: number) => `Rs. ${n.toLocaleString("en-IN")}`;

function isFinanceUser(user: ReturnType<typeof getCurrentUser>): boolean {
  return user?.department_id === "dept-finance" || user?.department_id === "dept-fin";
}

/** Renders a reimbursement's Monthly Expense Sheet off-screen, captures it
 * to a PDF once painted, and hands the result back - unmounts itself
 * either way so nothing lingers in the DOM. */
function PdfGenerator({ reimbursement, onDone }: { reimbursement: Reimbursement; onDone: (result: { blob: Blob } | null) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const container = containerRef.current;
        if (!container) throw new Error("PDF container not mounted.");
        const pageDivs = Array.from(container.querySelectorAll<HTMLElement>(":scope > div"));
        const { blob } = await exportPagesToPdf(pageDivs);
        if (!cancelled) onDone({ blob });
      } catch {
        if (!cancelled) onDone(null);
      }
    }, 50);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const data: ReimbursementSheetData = {
    employeeName: reimbursement.employee?.name ?? reimbursement.employeeId,
    employeeEmpno: reimbursement.employeeId,
    designation: reimbursement.employee?.designation,
    department: reimbursement.employee?.department,
    billToLabel: BILL_TO_LABELS[reimbursement.billTo],
    projectLabel: reimbursement.projectId,
    expenseCategory: reimbursement.expenseCategory,
    description: reimbursement.description,
    amount: reimbursement.amount,
    createdAt: reimbursement.createdAt,
    approverName: reimbursement.approver?.name ?? reimbursement.approverEmpno ?? "Senior management",
    approverDesignation: reimbursement.approver?.designation,
    employeeSignedAt: reimbursement.employeeSignedAt,
    approverSignedAt: reimbursement.approverSignedAt,
  };

  return (
    <div ref={containerRef} style={{ position: "fixed", left: "-9999px", top: 0 }} aria-hidden>
      {renderCompanyDoc("reimbursement-expense-sheet", data as unknown as Record<string, unknown>)}
    </div>
  );
}

export default function ReimbursementHrms() {
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;
  const inMyHrPortal = useMyHrPortal();
  const hrOrAdmin = worksFor(user, "payroll") && !inMyHrPortal;
  const canBrowseAll = hrOrAdmin || isFinanceUser(user);

  const [approvers, setApprovers] = useState<SeniorManagementApprover[]>([]);
  const [projects, setProjects] = useState<{ projectId: string; projectName: string }[]>([]);

  const [mine, setMine] = useState<Reimbursement[]>([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [pendingForMe, setPendingForMe] = useState<Reimbursement[]>([]);
  const [loadingPending, setLoadingPending] = useState(true);
  const [allReimbursements, setAllReimbursements] = useState<Reimbursement[]>([]);
  const [loadingAll, setLoadingAll] = useState(true);
  const [allStatusFilter, setAllStatusFilter] = useState<"ALL" | ReimbursementStatus>("ALL");
  const [allSearch, setAllSearch] = useState("");

  // Apply form state
  const [billTo, setBillTo] = useState<ReimbursementBillTo>("OFFICE");
  const [projectId, setProjectId] = useState("");
  const [expenseCategory, setExpenseCategory] = useState<ReimbursementExpenseCategory>("OTHER");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [approverEmpno, setApproverEmpno] = useState("");
  const [files, setFiles] = useState<{ name: string; url: string }[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const phone = useIsMobile();
  const [claiming, setClaiming] = useState(false);
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);

  // Review drawer state
  const [reviewItem, setReviewItem] = useState<Reimbursement | null>(null);
  const [reviewDeciding, setReviewDeciding] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [rejectRemark, setRejectRemark] = useState("");
  const [showRejectRemark, setShowRejectRemark] = useState(false);

  // PDF generation state
  const [pdfGeneratingFor, setPdfGeneratingFor] = useState<Reimbursement | null>(null);

  async function loadMine() {
    setLoadingMine(true);
    try {
      const res = await hrmsApi.listMyReimbursements();
      setMine(res.data ?? []);
    } catch {
      setMine([]);
    } finally {
      setLoadingMine(false);
    }
  }

  async function loadPendingForMe() {
    setLoadingPending(true);
    try {
      const res = await hrmsApi.listReimbursementsPendingForMe();
      setPendingForMe(res.data ?? []);
    } catch {
      setPendingForMe([]);
    } finally {
      setLoadingPending(false);
    }
  }

  async function loadAll() {
    if (!canBrowseAll) return;
    setLoadingAll(true);
    try {
      const res = await hrmsApi.listAllReimbursements(allStatusFilter === "ALL" ? undefined : allStatusFilter);
      setAllReimbursements(res.data ?? []);
    } catch {
      setAllReimbursements([]);
    } finally {
      setLoadingAll(false);
    }
  }

  useEffect(() => {
    // The finance view has no claim form, but it still has claims to approve.
    if (!hrOrAdmin) loadMine();
    loadPendingForMe();
    hrmsApi.getReimbursementApprovers().then((res) => setApprovers(res.data ?? [])).catch(() => setApprovers([]));
    // Claims are not tied to projects in the HR product.
    setProjects([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLiveRefresh(() => {
    if (!hrOrAdmin) loadMine();
    loadPendingForMe();
    hrmsApi.getReimbursementApprovers().then((res) => setApprovers(res.data ?? [])).catch(() => setApprovers([]));
    // Claims are not tied to projects in the HR product.
    setProjects([]);
  });

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allStatusFilter]);
  useLiveRefresh(() => {
    loadAll();
  });

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingFile(true);
    try {
      const { storagePath } = await hrmsApi.uploadReimbursementReceipt(file);
      setFiles((prev) => [...prev, { name: file.name, url: storagePath }]);
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "File upload failed.");
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    if (!description.trim() || !amount) {
      setApplyError("Say what it was for and how much.");
      return;
    }
    if (billTo === "PROJECT" && !projectId) {
      setApplyError("Select which project to bill this to.");
      return;
    }
    setApplySubmitting(true);
    setApplyError(null);
    setApplySuccess(null);
    try {
      await hrmsApi.applyForReimbursement({
        billTo,
        projectId: billTo === "PROJECT" ? projectId : undefined,
        expenseCategory,
        description: description.trim(),
        amount: Number(amount),
        approverEmpno,
        files,
      });
      setApplySuccess("Reimbursement submitted and digitally signed.");
      setBillTo("OFFICE");
      setProjectId("");
      setExpenseCategory("OTHER");
      setDescription("");
      setAmount("");
      setApproverEmpno("");
      setFiles([]);
      loadMine();
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "Failed to submit reimbursement.");
    } finally {
      setApplySubmitting(false);
    }
  }

  function openReview(item: Reimbursement) {
    setReviewItem(item);
    setReviewError(null);
    setRejectRemark("");
    setShowRejectRemark(false);
  }

  const approverName = (r: Reimbursement) => r.approver?.name?.trim() || approvers.find((a) => a.empNo === r.approverEmpno)?.name || r.approverEmpno || "Senior management";

  /** A click anywhere on a row opens the claim; buttons and menus inside the row keep their own job. */
  function openFromRow(e: React.MouseEvent, r: Reimbursement) {
    const el = e.target as HTMLElement;
    if (!e.currentTarget.contains(el) || el.closest("button, a, input, [role=menu], [role=menuitem], [role=dialog]")) return;
    openReview(r);
  }

  function closeReview() {
    setReviewItem(null);
    setReviewError(null);
    setRejectRemark("");
    setShowRejectRemark(false);
  }

  async function submitReview(decision: "APPROVED" | "REJECTED") {
    if (!reviewItem) return;
    if (decision === "REJECTED" && !rejectRemark.trim()) {
      setShowRejectRemark(true);
      setReviewError("A remark is required to reject.");
      return;
    }
    setReviewDeciding(true);
    setReviewError(null);
    try {
      await hrmsApi.decideReimbursement(reviewItem.id, decision, decision === "REJECTED" ? rejectRemark.trim() : undefined);
      closeReview();
      loadPendingForMe();
      loadAll();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Failed to record decision.");
    } finally {
      setReviewDeciding(false);
    }
  }

  async function handleGeneratePdf(reimbursement: Reimbursement) {
    setPdfGeneratingFor(reimbursement);
  }

  async function handlePdfReady(reimbursement: Reimbursement, result: { blob: Blob } | null) {
    setPdfGeneratingFor(null);
    if (!result) return;
    const filename = `Expense-Sheet-${reimbursement.employeeId}-${reimbursement.createdAt.slice(0, 10)}.pdf`;
    downloadBlob(result.blob, filename);
    try {
      const { downloadURL } = await uploadCompanyDoc(result.blob, filename, "reimbursements");
      await hrmsApi.attachReimbursementPdf(reimbursement.id, downloadURL);
      loadMine();
      loadAll();
    } catch {
      // Local download already happened; storing the URL is best-effort.
    }
  }

  const approverOptions = approvers.map((a) => ({ value: a.empNo, label: a.name, hint: a.designation ?? undefined }));
  const projectOptions = projects.map((p) => ({ value: p.projectId, label: p.projectName }));

  if (!empno) {
    return (
      <PageContainer title="Reimbursements">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  // The "Approvals Awaiting You" card is for people who actually approve
  // reimbursements. Junior employees never do, so it is hidden for them in
  // the My HR portal; managers and up keep it, and the HR / finance view
  // (outside the portal) always shows it.
  const showApprovals =
    !inMyHrPortal ||
    user?.role === "TEAM_LEADER" ||
    user?.role === "SENIOR_MANAGER" ||
    user?.role === "MANAGEMENT";

  const approvalsContent = (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground mb-3">Approvals Awaiting You</div>
        {loadingPending && <div className="py-6 text-center text-muted-foreground">Loading...</div>}
        {!loadingPending && pendingForMe.length === 0 && <div className="py-6 text-center text-muted-foreground">Nothing pending your approval.</div>}
        <ul className="divide-y divide-border">
          {!loadingPending && pendingForMe.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <div className="text-body font-medium text-foreground">{r.employee?.name ?? r.employeeId}</div>
                <div className="text-caption text-muted-foreground">{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory]} · {fmt(r.createdAt)} · {r.files.length} file{r.files.length === 1 ? "" : "s"}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold tabular text-foreground">{fmtRupee(r.amount)}</span>
                <Button size="sm" onClick={() => openReview(r)}>Review</Button>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );

  const myContent = (
    <div className="space-y-6">
      <div className="grid items-stretch gap-6 @3xl:grid-cols-[2fr_3fr]">
      {phone && !claiming && <Button className="w-full" onClick={() => setClaiming(true)}>New claim</Button>}
      <Card className={`border-border ${phone && !claiming ? "hidden" : ""}`}>
        <CardContent className="pt-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-overline text-muted-foreground">New claim</div>
            {phone && <button type="button" className="text-caption font-semibold text-primary" onClick={() => setClaiming(false)}>Close</button>}
          </div>

          <form onSubmit={handleApply} className="space-y-4">
            <div>
              <div>
                <Label className="mb-1.5">Expense type</Label>
                <Select value={expenseCategory} onValueChange={(v) => setExpenseCategory(v as ReimbursementExpenseCategory)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(REIMBURSEMENT_EXPENSE_CATEGORY_LABELS) as ReimbursementExpenseCategory[]).map((c) => (
                      <SelectItem key={c} value={c}>{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[c]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="mb-1.5">What was it for?</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="- Cab fare to client site&#10;- Toll charges" />
            </div>

            <div>
              <Label className="mb-1.5">Amount</Label>
                <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <p className="mt-1 text-caption text-muted-foreground">Your department head approves it first, then Finance.</p>
            </div>

            <div>
              <Label className="mb-1.5">Receipts / Files</Label>
              <Input type="file" onChange={handleFileSelected} disabled={uploadingFile} />
              {uploadingFile && <div className="text-caption text-muted-foreground mt-1">Uploading...</div>}
              {files.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {files.map((f, i) => (
                    <li key={i} className="text-caption text-muted-foreground flex items-center justify-between">
                      <span>{f.name}</span>
                      <button type="button" className="text-destructive hover:underline" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {applyError && (
              <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{applyError}</div>
            )}
            {applySuccess && (
              <div className="text-body text-good bg-good-soft border border-good/20 rounded-field px-4 py-3">{applySuccess}</div>
            )}

            <Button type="submit" disabled={applySubmitting}>
              {applySubmitting ? "Submitting..." : "Submit & Sign"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-border flex min-h-0 flex-col overflow-hidden">
        <CardContent className="flex min-h-0 flex-1 flex-col pt-6">
          <div className="text-overline text-muted-foreground mb-3 shrink-0">My Reimbursements</div>
          {phone && (
            <ul className="divide-y divide-border">
              {loadingMine && <li><Loader /></li>}
              {!loadingMine && mine.length === 0 && <li className="py-6 text-center text-muted-foreground">No claims yet.</li>}
              {!loadingMine && mine.map((r) => (
                <li key={r.id} className="py-2.5 cursor-pointer" onClick={(e) => openFromRow(e, r)}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[14px] font-medium">{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory]}</span>
                    <span className="text-[15px] font-semibold tabular">{fmtRupee(r.amount)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[12.5px] text-muted-foreground">{fmt(r.createdAt)}</span>
                    <span className="flex items-center gap-1">
                      <Badge variant={STATUS_VARIANTS[r.status]}>{r.status.replace("_", " ")}</Badge>
                      {r.status === "PENDING_APPROVAL" && <ReminderButton entityType="Reimbursement" entityId={r.id} title={`Reimbursement: ${fmtRupee(r.amount)}`} />}
                      {r.status === "PENDING_APPROVAL" && (
                        <SentActions kind="claim" id={r.id} what="claim" onDone={loadMine}
                          fields={[{ name: "amount", label: "Amount (Rs.)", value: r.amount, type: "number" }, { name: "description", label: "Description", value: r.description, type: "long" }]} />
                      )}
                      {r.status === "APPROVED" && (
                        <RowActions moreActions={[r.pdfUrl
                          ? { kind: "download", label: "Download PDF", onClick: () => window.open(r.pdfUrl!, "_blank", "noopener") }
                          : { kind: "custom", icon: FileText, label: "Make PDF", onClick: () => handleGeneratePdf(r) }]} />
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className={phone ? "hidden" : "min-h-0 flex-1 overflow-auto scroll-thin"}>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Bill To</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Approver</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingMine && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                )}
                {!loadingMine && mine.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No reimbursements yet.</TableCell></TableRow>
                )}
                {!loadingMine && mine.map((r) => (
                  <TableRow key={r.id} className="hover:bg-muted cursor-pointer" onClick={(e) => openFromRow(e, r)}>
                    <TableCell className="text-foreground">{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory]}</TableCell>
                    <TableCell className="text-muted-foreground">{BILL_TO_LABELS[r.billTo]}</TableCell>
                    <TableCell className="font-medium text-foreground">{fmtRupee(r.amount)}</TableCell>
                    <TableCell className="text-muted-foreground">{approverName(r)}</TableCell>
                    <TableCell><Badge variant={STATUS_VARIANTS[r.status]}>{r.status.replace("_", " ")}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">{fmt(r.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      {r.status === "PENDING_APPROVAL" && (
                        <SentActions kind="claim" id={r.id} what="claim" onDone={loadMine}
                          fields={[{ name: "amount", label: "Amount (Rs.)", value: r.amount, type: "number" }, { name: "description", label: "Description", value: r.description, type: "long" }]} />
                      )}
                      {r.status === "PENDING_APPROVAL" && (
                        <ReminderButton
                          entityType="Reimbursement"
                          entityId={r.id}
                          title={`Reimbursement: ${fmtRupee(r.amount)}`}
                        />
                      )}
                      {r.status === "APPROVED" && (
                        r.pdfUrl ? (
                          <DownloadMenu label="Download" options={[{ format: "PDF", run: () => window.open(r.pdfUrl, "_blank", "noopener") }]} />
                        ) : (
                          <Button size="sm" variant="outline" disabled={!!pdfGeneratingFor} onClick={() => handleGeneratePdf(r)}>
                            Generate PDF
                          </Button>
                        )
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      </div>

      {showApprovals && (!phone || pendingForMe.length > 0) && approvalsContent}
    </div>
  );

  const filteredAllReimbursements = allReimbursements.filter((r) => {
    const q = allSearch.trim().toLowerCase();
    if (!q) return true;
    return [
      r.employee?.name, r.employeeId, r.employee?.department,
      REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory], r.approverEmpno, r.description,
    ].some((v) => v && v.toLowerCase().includes(q));
  });

  const allContent = (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="mb-4 space-y-3">
          <div className="text-overline text-muted-foreground">Every Reimbursement</div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={allSearch}
              onChange={(e) => setAllSearch(e.target.value)}
              placeholder="Search by employee, department, category..."
              className="w-72"
            />
            <Select value={allStatusFilter} onValueChange={(v) => setAllStatusFilter(v as typeof allStatusFilter)}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="PENDING_APPROVAL">Pending Approval</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Approver</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Submitted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingAll && (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
              )}
              {!loadingAll && filteredAllReimbursements.length === 0 && (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  {allReimbursements.length === 0 ? "No reimbursements found." : "No reimbursements match your search."}
                </TableCell></TableRow>
              )}
              {!loadingAll && filteredAllReimbursements.map((r) => (
                <TableRow key={r.id} className="hover:bg-muted cursor-pointer" onClick={(e) => openFromRow(e, r)}>
                  <TableCell>
                    <div className="font-medium text-foreground">{r.employee?.name ?? r.employeeId}</div>
                    <div className="text-caption text-muted-foreground font-mono">{r.employeeId}</div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{r.employee?.department ?? "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory]}</TableCell>
                  <TableCell className="font-medium text-foreground">{fmtRupee(r.amount)}</TableCell>
                  <TableCell className="text-muted-foreground">{approverName(r)}</TableCell>
                  <TableCell><Badge variant={STATUS_VARIANTS[r.status]}>{r.status.replace("_", " ")}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{fmt(r.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <PageContainer title="Reimbursements">
      {hrOrAdmin ? (
        // Finance view: what is waiting for them, then every claim. Their own claims are filed from My HR.
        <div className="space-y-6">
          {approvalsContent}
          {allContent}
        </div>
      ) : canBrowseAll ? (
        <Tabs defaultValue="mine" className="w-full">
          <TabsList>
            <TabsTrigger value="mine">My Reimbursements</TabsTrigger>
            <TabsTrigger value="all">All Reimbursements</TabsTrigger>
          </TabsList>
          <TabsContent value="mine" className="mt-4">{myContent}</TabsContent>
          <TabsContent value="all" className="mt-4">{allContent}</TabsContent>
        </Tabs>
      ) : (
        myContent
      )}

      <Dialog open={!!reviewItem} onOpenChange={(open) => !open && closeReview()}>
        <DialogContent resizable resizeKey="global-erp.reimbursement.review.width" defaultWidth={560} minWidth={380} className="max-h-[92dvh] overflow-y-auto">
          {reviewItem && (
            <>
              <DialogHeader>
                <DialogTitle>Reimbursement</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <div className="text-caption text-muted-foreground">Employee</div>
                  <div className="text-body font-medium text-foreground">{reviewItem.employee?.name ?? reviewItem.employeeId}</div>
                </div>
                <div>
                  <div className="text-caption text-muted-foreground">Category / Bill To</div>
                  <div className="text-body text-foreground">{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[reviewItem.expenseCategory]} - {BILL_TO_LABELS[reviewItem.billTo]}</div>
                </div>
                <div>
                  <div className="text-caption text-muted-foreground">Description</div>
                  <div className="text-body text-foreground whitespace-pre-line">{reviewItem.description}</div>
                </div>
                <div>
                  <div className="text-caption text-muted-foreground">Amount</div>
                  <div className="text-page-title font-medium text-foreground">{fmtRupee(reviewItem.amount)}</div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["Status", reviewItem.status.replace("_", " ")],
                    ["Submitted", fmt(reviewItem.createdAt)],
                    [reviewItem.status === "PENDING_APPROVAL" ? "Waiting for" : "Decided by", approverName(reviewItem)],
                    ["Decided on", reviewItem.decidedAt ? fmt(reviewItem.decidedAt) : "-"],
                    ["Department", reviewItem.employee?.department ?? "-"],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <div className="text-caption text-muted-foreground">{k}</div>
                      <div className="text-body text-foreground">{v}</div>
                    </div>
                  ))}
                </div>
                {reviewItem.rejectReason && (
                  <div>
                    <div className="text-caption text-muted-foreground">Reason for rejection</div>
                    <div className="text-body text-foreground">{reviewItem.rejectReason}</div>
                  </div>
                )}
                <div>
                  <div className="text-caption text-muted-foreground mb-1">Files</div>
                  {reviewItem.files.length > 0 ? <FilePreviews files={reviewItem.files} /> : <div className="text-body text-muted-foreground">No file was attached.</div>}
                </div>

                {showRejectRemark && (
                  <div>
                    <Label className="mb-1.5">Reason for rejection (required)</Label>
                    <Textarea value={rejectRemark} onChange={(e) => setRejectRemark(e.target.value)} rows={3} />
                  </div>
                )}

                {reviewError && (
                  <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{reviewError}</div>
                )}
              </div>
              {reviewItem.status === "PENDING_APPROVAL" && reviewItem.approverEmpno === empno && (
              <DialogFooter>
                <Button variant="outline" disabled={reviewDeciding} onClick={() => (showRejectRemark ? submitReview("REJECTED") : setShowRejectRemark(true))}>
                  Reject
                </Button>
                <Button disabled={reviewDeciding} onClick={() => submitReview("APPROVED")}>
                  Approve
                </Button>
              </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {pdfGeneratingFor && (
        <PdfGenerator reimbursement={pdfGeneratingFor} onDone={(result) => handlePdfReady(pdfGeneratingFor, result)} />
      )}
    </PageContainer>
  );
}

