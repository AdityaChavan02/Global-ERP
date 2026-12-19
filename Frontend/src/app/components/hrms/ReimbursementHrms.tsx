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
import { GridTable } from "../ui/grid-table";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { Search } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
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

const STATUS_LABELS: Record<ReimbursementStatus, string> = { PENDING_APPROVAL: "Pending approval", APPROVED: "Approved", REJECTED: "Rejected" };
const fmtLong = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-body text-foreground">{children}</dd>
    </div>
  );
}

/** One attached file: its name and an Open link, with the preview drawn only when asked for, so a big file costs nothing until then. */
function ReceiptRow({ file }: { file: Reimbursement["files"][number] }) {
  const [show, setShow] = useState(false);
  return (
    <li className="py-2">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-body text-foreground"><FileText className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="truncate">{file.name}</span></span>
        <button type="button" onClick={() => setShow((v) => !v)} className="shrink-0 text-caption font-semibold text-primary hover:underline">{show ? "Hide" : "Preview"}</button>
      </div>
      {show && <div className="mt-2"><FilePreviews files={[file]} /></div>}
    </li>
  );
}

function ReimbursementDetail({ item, approverName, canDecide, deciding, error, showReject, remark, onRemark, onApprove, onReject }: {
  item: Reimbursement; approverName: string; canDecide: boolean; deciding: boolean; error: string | null; showReject: boolean; remark: string;
  onRemark: (v: string) => void; onApprove: () => void; onReject: () => void;
}) {
  const person = item.employee?.name ?? item.employeeId;
  const role = [item.employee?.designation, item.employee?.department].filter(Boolean).join(" · ");
  const steps = [
    { label: "Submitted and signed", who: person, when: item.employeeSignedAt ?? item.createdAt, done: true },
    item.status === "PENDING_APPROVAL"
      ? { label: "Waiting for approval", who: approverName, when: null, done: false }
      : { label: item.status === "APPROVED" ? "Approved" : "Rejected", who: approverName, when: item.decidedAt ?? item.approverSignedAt, done: true },
  ];
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1 space-y-7 px-6 py-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-caption text-muted-foreground">Amount</div>
            <div className="text-page-title font-semibold tabular text-foreground">{fmtRupee(item.amount)}</div>
          </div>
          <Badge variant={STATUS_VARIANTS[item.status]}>{STATUS_LABELS[item.status]}</Badge>
        </div>

        <div>
          <div className="text-caption text-muted-foreground">What it was for</div>
          <p className="mt-1 whitespace-pre-line text-body leading-relaxed text-foreground">{item.description}</p>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
          <Field label="Employee"><span className="font-medium">{person}</span><span className="block text-caption text-muted-foreground">{item.employeeId}{role ? ` · ${role}` : ""}</span></Field>
          <Field label="Billed to">{BILL_TO_LABELS[item.billTo]}{item.projectId ? <span className="block text-caption text-muted-foreground">{item.projectId}</span> : null}</Field>
          <Field label="Submitted">{fmtLong(item.createdAt)}</Field>
          <Field label={item.status === "PENDING_APPROVAL" ? "Waiting for" : "Decided by"}>{approverName}</Field>
        </dl>

        <ol className="space-y-4">
          {steps.map((st, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex flex-col items-center">
                <span className={`mt-1 h-2.5 w-2.5 rounded-full ${st.done ? (st.label === "Rejected" ? "bg-crit" : "bg-primary") : "bg-muted-foreground/40"}`} />
                {i < steps.length - 1 && <span className="mt-1 w-px flex-1 bg-border" />}
              </span>
              <div className="pb-1">
                <div className="text-body font-medium text-foreground">{st.label}</div>
                <div className="text-caption text-muted-foreground">{st.who}{st.when ? ` · ${fmtLong(st.when)}` : ""}</div>
              </div>
            </li>
          ))}
        </ol>

        {item.rejectReason && (
          <div>
            <div className="text-caption text-muted-foreground">Reason for rejection</div>
            <p className="mt-1 text-body text-crit">{item.rejectReason}</p>
          </div>
        )}

        <div>
          <div className="text-caption text-muted-foreground">Receipts</div>
          {item.files.length > 0
            ? <ul className="mt-1 divide-y divide-border">{item.files.map((f) => <ReceiptRow key={f.id} file={f} />)}</ul>
            : <p className="mt-1 text-body text-muted-foreground">No file was attached.</p>}
        </div>

        {showReject && (
          <div>
            <Label className="mb-1.5">Reason for rejection (required)</Label>
            <Textarea value={remark} onChange={(e) => onRemark(e.target.value)} rows={3} autoFocus />
          </div>
        )}
        {error && <p className="text-body text-crit">{error}</p>}
      </div>

      {canDecide && (
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-background px-6 py-4">
          <Button variant="outline" disabled={deciding} onClick={onReject}>{showReject ? "Confirm rejection" : "Reject"}</Button>
          <Button disabled={deciding} onClick={onApprove}>{deciding ? "Saving..." : "Approve"}</Button>
        </div>
      )}
    </div>
  );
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
    setLoadingMine((v) => v);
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
    setLoadingPending((v) => v);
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
    setLoadingAll((v) => v);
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
      setApplyError(err instanceof Error ? err.message : "File upload didn't go through.");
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
      setApplyError(err instanceof Error ? err.message : "We couldn't submit reimbursement just now. Please try again.");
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

  // The pieces the tables' stable columns read, kept in a ref so the columns never have to be rebuilt.
  const live = useRef({ approverName, loadMine, pdfFor: handleGeneratePdf, pdfBusy: !!pdfGeneratingFor });
  live.current = { approverName, loadMine, pdfFor: handleGeneratePdf, pdfBusy: !!pdfGeneratingFor };
  const statusBadge = (r: Reimbursement) => <Badge variant={STATUS_VARIANTS[r.status]}>{STATUS_LABELS[r.status]}</Badge>;

  const mineColumns = useMemo<ColumnDef<Reimbursement, any>[]>(() => [
    { id: "category", header: "Category", accessorFn: (r) => REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory] },
    { id: "billTo", header: "Bill to", accessorFn: (r) => BILL_TO_LABELS[r.billTo], cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span> },
    { id: "amount", header: "Amount", accessorFn: (r) => r.amount, cell: ({ row }) => <span className="font-medium tabular">{fmtRupee(row.original.amount)}</span> },
    { id: "approver", header: "Approver", accessorFn: (r) => live.current.approverName(r), cell: ({ row }) => <span className="text-muted-foreground">{live.current.approverName(row.original)}</span> },
    { id: "status", header: "Status", accessorFn: (r) => r.status, cell: ({ row }) => statusBadge(row.original) },
    { id: "submitted", header: "Submitted", accessorFn: (r) => r.createdAt, cell: ({ row }) => <span className="text-muted-foreground">{fmt(row.original.createdAt)}</span> },
    { id: "actions", header: "", enableSorting: false, cell: ({ row }) => {
      const r = row.original;
      return (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {r.status === "PENDING_APPROVAL" && (
            <SentActions kind="claim" id={r.id} what="claim" onDone={() => live.current.loadMine()}
              fields={[{ name: "amount", label: "Amount (Rs.)", value: r.amount, type: "number" }, { name: "description", label: "Description", value: r.description, type: "long" }]} />
          )}
          {r.status === "PENDING_APPROVAL" && <ReminderButton entityType="Reimbursement" entityId={r.id} title={`Reimbursement: ${fmtRupee(r.amount)}`} />}
          {r.status === "APPROVED" && (r.pdfUrl
            ? <DownloadMenu label="Download" options={[{ format: "PDF", run: () => window.open(r.pdfUrl!, "_blank", "noopener") }]} />
            : <Button size="sm" variant="outline" onClick={() => live.current.pdfFor(r)}>Generate PDF</Button>)}
        </div>
      );
    } },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], []);

  const allColumns = useMemo<ColumnDef<Reimbursement, any>[]>(() => [
    { id: "employee", header: "Employee", accessorFn: (r) => r.employee?.name ?? r.employeeId, cell: ({ row }) => (
      <div><div className="font-medium text-foreground">{row.original.employee?.name ?? row.original.employeeId}</div><div className="font-mono text-caption text-muted-foreground">{row.original.employeeId}</div></div>
    ) },
    { id: "department", header: "Department", accessorFn: (r) => r.employee?.department ?? "-", cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span> },
    { id: "category", header: "Category", accessorFn: (r) => REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory], cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span> },
    { id: "amount", header: "Amount", accessorFn: (r) => r.amount, cell: ({ row }) => <span className="font-medium tabular">{fmtRupee(row.original.amount)}</span> },
    { id: "approver", header: "Approver", accessorFn: (r) => live.current.approverName(r), cell: ({ row }) => <span className="text-muted-foreground">{live.current.approverName(row.original)}</span> },
    { id: "status", header: "Status", accessorFn: (r) => r.status, cell: ({ row }) => statusBadge(row.original) },
    { id: "submitted", header: "Submitted", accessorFn: (r) => r.createdAt, cell: ({ row }) => <span className="text-muted-foreground">{fmt(row.original.createdAt)}</span> },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], []);

  const pendingColumns = useMemo<ColumnDef<Reimbursement, any>[]>(() => [
    { id: "employee", header: "Employee", accessorFn: (r) => r.employee?.name ?? r.employeeId, cell: ({ row }) => <span className="font-medium text-foreground">{row.original.employee?.name ?? row.original.employeeId}</span> },
    { id: "category", header: "Category", accessorFn: (r) => REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory], cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span> },
    { id: "submitted", header: "Submitted", accessorFn: (r) => r.createdAt, cell: ({ row }) => <span className="text-muted-foreground">{fmt(row.original.createdAt)}</span> },
    { id: "files", header: "Files", accessorFn: (r) => r.files.length, cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span> },
    { id: "amount", header: "Amount", accessorFn: (r) => r.amount, cell: ({ row }) => <span className="font-semibold tabular">{fmtRupee(row.original.amount)}</span> },
    { id: "review", header: "", enableSorting: false, cell: () => <span className="text-caption font-semibold text-primary">Review</span> },
  ], []);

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
    <section className="space-y-2">
      <h2 className="text-heading font-semibold text-foreground">Approvals awaiting you</h2>
      <GridTable<Reimbursement> data={pendingForMe} columns={pendingColumns} getRowId={(r) => r.id} loading={loadingPending} emptyText="Nothing pending your approval." onRowClick={openReview} />
    </section>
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

      <section className="flex min-h-0 flex-col">
        <div>
          <h2 className="mb-2 shrink-0 text-heading font-semibold text-foreground">My reimbursements</h2>
          {phone && (
            <ul className="divide-y divide-border">
              {loadingMine && <li><Loader /></li>}
              {!loadingMine && mine.length === 0 && <li className="py-6 text-center text-muted-foreground">No claims yet.</li>}
              {!loadingMine && mine.map((r) => (
                <li key={r.id} className="py-2.5 cursor-pointer" onClick={(e) => openFromRow(e, r)}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-body font-medium">{REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[r.expenseCategory]}</span>
                    <span className="text-body font-semibold tabular">{fmtRupee(r.amount)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-caption text-muted-foreground">{fmt(r.createdAt)}</span>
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
          <div className={phone ? "hidden" : "min-h-0 flex-1"}>
            <GridTable<Reimbursement> data={mine} columns={mineColumns} getRowId={(r) => r.id} loading={loadingMine} emptyText="No reimbursements yet." onRowClick={openReview} />
          </div>
        </div>
      </section>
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
    <section className="space-y-3">
      <h2 className="text-heading font-semibold text-foreground">Every reimbursement</h2>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={allSearch} onChange={(e) => setAllSearch(e.target.value)} placeholder="Search employee, department, category" className="pl-8" />
        </div>
        <Select value={allStatusFilter} onValueChange={(v) => setAllStatusFilter(v as typeof allStatusFilter)}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="PENDING_APPROVAL">Pending approval</SelectItem>
            <SelectItem value="APPROVED">Approved</SelectItem>
            <SelectItem value="REJECTED">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <GridTable<Reimbursement> data={filteredAllReimbursements} columns={allColumns} getRowId={(r) => r.id} loading={loadingAll}
        emptyText={allReimbursements.length === 0 ? "No reimbursements found." : "No reimbursements match your search."} onRowClick={openReview} storageKey="reimbursements-all" />
    </section>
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

      <ResizableDrawer open={!!reviewItem} onClose={closeReview} title="Reimbursement" subtitle={reviewItem ? REIMBURSEMENT_EXPENSE_CATEGORY_LABELS[reviewItem.expenseCategory] : undefined}>
        {reviewItem && (
          <ReimbursementDetail
            item={reviewItem}
            approverName={approverName(reviewItem)}
            canDecide={reviewItem.status === "PENDING_APPROVAL" && reviewItem.approverEmpno === empno}
            deciding={reviewDeciding}
            error={reviewError}
            showReject={showRejectRemark}
            remark={rejectRemark}
            onRemark={setRejectRemark}
            onApprove={() => submitReview("APPROVED")}
            onReject={() => (showRejectRemark ? submitReview("REJECTED") : setShowRejectRemark(true))}
          />
        )}
      </ResizableDrawer>

      {pdfGeneratingFor && (
        <PdfGenerator reimbursement={pdfGeneratingFor} onDone={(result) => handlePdfReady(pdfGeneratingFor, result)} />
      )}
    </PageContainer>
  );
}

