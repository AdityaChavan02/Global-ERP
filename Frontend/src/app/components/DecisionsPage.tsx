import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveRefresh } from "../hooks/useLiveRefresh";
import { useNavigate } from "react-router";
import { Check, X, ExternalLink } from "lucide-react";
import PageContainer from "./shell/PageContainer";
import { AllArrearRequests } from "./hrms/ArrearRequests";
import { notify } from "./ui/notify";
import { askRemark } from "./ui/ask-remark";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { hrmsApi, HrmsNotification } from "../services/hrmsApi";
import { notificationHref } from "../utils/notificationLink";

// Only things somebody asked for. Device, reminder and system alerts stay in the notification bell.
const REQUEST_TYPES: Record<string, string> = {
  leave_approval_pending: "Leave",
  attendance_regularisation_pending: "Attendance correction",
  regularisation_senior: "Attendance correction",
  punch_review: "Missed punch",
  punch_missing: "Missed punch",
  late_stay_request: "Waiver",
  late_stay_senior: "Waiver",
  comp_off_work_pending: "Comp-off",
  arrear_head: "Arrear",
  arrear_hr: "Arrear",
  reimbursement_pending: "Reimbursement",
  requisition_pending: "Hiring",
  requisition_senior: "Hiring",
  recruitment_final_approval: "Hiring",
  recruitment_application_review: "Hiring",
  jd_request: "Job description",
  salary_proposal: "Salary",
  training_requested: "Training",
  training_senior: "Training",
  pin_reset_requested: "PIN reset",
  grievance_submitted: "Issue",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** One table of requests waiting for this person. Where a request can be settled here it has Approve and Reject, each with a remark. */
export default function DecisionsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HrmsNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [kind, setKind] = useState("All");

  const load = useCallback(async () => {
    try {
      const res = await hrmsApi.listNotifications({ limit: 300 });
      setItems(res.data ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  useLiveRefresh(() => void load());

  const waiting = useMemo(
    () => items.filter((n) => n.requiresAction && !n.actionTakenAt && REQUEST_TYPES[n.type]).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [items],
  );
  const kinds = useMemo(() => {
    const count = new Map<string, number>();
    for (const n of waiting) count.set(REQUEST_TYPES[n.type], (count.get(REQUEST_TYPES[n.type]) ?? 0) + 1);
    return [["All", waiting.length] as const, ...count];
  }, [waiting]);
  const rows = kind === "All" ? waiting : waiting.filter((n) => REQUEST_TYPES[n.type] === kind);

  const decide = async (n: HrmsNotification, decision: "APPROVED" | "REJECTED") => {
    if (busy) return;
    const remark = await askRemark(decision, n.title);
    if (!remark) return;
    setBusy(n.id);
    try {
      await hrmsApi.quickDecideNotification(n.id, decision, remark);
      notify.success(decision === "APPROVED" ? "Approved." : "Rejected.");
      setItems((prev) => prev.filter((x) => x.id !== n.id));
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't record the decision just now. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <PageContainer title="Decisions">
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Request type">
        {kinds.map(([name, n]) => (
          <Button key={name} size="sm" variant={kind === name ? "default" : "outline"} aria-pressed={kind === name} onClick={() => setKind(name)}>
            {name} <span className="tabular-nums opacity-70">{n}</span>
          </Button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Request</TableHead>
              <TableHead>Details</TableHead>
              <TableHead>Received</TableHead>
              <TableHead className="text-right">Decision</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((n) => {
              const href = notificationHref(n);
              return (
                <TableRow key={n.id}>
                  <TableCell><Badge variant="secondary">{REQUEST_TYPES[n.type]}</Badge></TableCell>
                  <TableCell className="min-w-48 whitespace-normal font-medium">{n.title}</TableCell>
                  <TableCell className="min-w-64 max-w-md whitespace-normal text-muted-foreground"><span className="line-clamp-2" title={n.body}>{n.body}</span></TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{when(n.createdAt)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      {n.quickDecidable && (
                        <>
                          <Button size="sm" disabled={!!busy} onClick={() => decide(n, "APPROVED")}><Check /> Approve</Button>
                          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => decide(n, "REJECTED")}><X /> Reject</Button>
                        </>
                      )}
                      {href && <Button size="sm" variant="ghost" onClick={() => navigate(href)}><ExternalLink /> Open</Button>}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {(loading || rows.length === 0) && <div className="px-4 py-10 text-center text-body text-muted-foreground">{loading ? "Loading…" : "Nothing is waiting for you."}</div>}
      </div>
      <AllArrearRequests />
    </PageContainer>
  );
}
