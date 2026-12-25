import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { Mail, ClipboardCheck, CheckCircle2, AlertTriangle, Circle, ChevronLeft, ChevronRight, FileText, Loader2 } from "lucide-react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { hrmsApi, PayslipMailItem, PayslipMailPlan } from "../../services/hrmsApi";
import { API_BASE, refreshOnce } from "../../services/apiClient";
import { Hint } from "../ui/hint";

import { askConfirm } from "../ui/confirm-dialog";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * The month's payroll run, in three steps:
 *   1. Confirm payroll. This builds every payslip from attendance and the current rules; nothing is emailed.
 *   2. Check every payslip in the side panel (the PDF exactly as it will be sent). Each one is marked as checked.
 *   3. Send. The button only works once every payslip has been checked.
 */
export default function PayslipMailPanel({ month, year }: { month: number; year: number }) {
  const [plan, setPlan] = useState<PayslipMailPlan | null>(null);
  const [mail, setMail] = useState<{ configured: boolean; message: string; payslipSender: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [resend, setResend] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [runOpen, setRunOpen] = useState(false);
  const loadedOnce = useRef(false);
  const [report, setReport] = useState<{ sent: number; failed: number; skipped: number; mails: { kind: string; recipient: string; subject: string; count: number; ok: boolean; error?: string }[] } | null>(null);

  const load = useCallback(async () => {
    if (!month || !year) return;
    if (!loadedOnce.current) setLoading((v) => v);
    try {
      const r = await hrmsApi.getPayslipMailPlan(month, year);
      setPlan(r.plan);
      setMail(r.mail);
      loadedOnce.current = true;
    } catch (e) {
      setPlan(null);
      notify.error(e instanceof Error ? e.message : "We couldn't work out who gets which payslip just now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [month, year]);
  useEffect(() => { loadedOnce.current = false; setReport(null); setOpen(null); load(); }, [load]);
  useLiveRefresh(() => void load());

  async function confirm(undo = false) {
    if (undo && !(await askConfirm("Withdraw the confirmation? Every payslip will need to be checked again after you confirm again."))) return;
    setBusy(true);
    try {
      if (undo) await hrmsApi.unconfirmPayroll(month, year); else await hrmsApi.confirmPayroll(month, year);
      notify.success(undo ? "Confirmation withdrawn." : "Payroll confirmed and every payslip generated. Now check each one.");
      await load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't do that just now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!(await askConfirm(`Send ${pending} payslip${pending === 1 ? "" : "s"} by email now?`))) return;
    setBusy(true);
    setReport(null);
    try {
      // A few at a time, so no request runs for minutes. A department's people stay together (one mail).
      // Anything already sent is skipped, so pressing Send again carries on where it stopped.
      const wanted = (i: { alreadySent?: unknown }) => resend || !i.alreadySent;
      const own = (plan?.individual ?? []).filter(wanted).map((i) => i.empNo);
      const batches = [
        ...Array.from({ length: Math.ceil(own.length / 4) }, (_, n) => own.slice(n * 4, n * 4 + 4)),
        ...(plan?.departments ?? []).map((d) => d.items.filter(wanted).map((i) => i.empNo)).filter((b) => b.length > 0),
      ];
      const total = { sent: 0, failed: 0, skipped: 0, mails: [] as NonNullable<typeof report>["mails"] };
      for (const empNos of batches) {
        const r = await hrmsApi.sendPayslipMail({ month, year, resend, empNos });
        if (r.message && !r.report?.mails?.length) { notify.error(r.message); break; }
        if (r.report) {
          total.sent += r.report.sent; total.failed += r.report.failed; total.mails.push(...r.report.mails);
          setReport({ ...total, mails: [...total.mails] });
        }
      }
      if (total.failed > 0) notify.error(`${total.failed} payslip(s) could not be sent. See the list below.`);
      else if (total.sent > 0) notify.success(`Sent ${total.sent} payslip(s).`);
      await load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  const conf = plan?.confirmation;
  const confirmed = !!conf && (!conf.required || conf.confirmed);
  const sendable = plan ? plan.items.filter((i) => i.route !== "BLOCKED") : [];
  const reviewDone = plan?.review.done ?? 0;
  const reviewTotal = plan?.review.total ?? 0;
  const allChecked = reviewTotal > 0 && reviewDone >= reviewTotal;
  const pending = sendable.filter((i) => resend || !i.alreadySent).length;
  const canSend = confirmed && allChecked && !!mail?.configured && pending > 0;
  const step = !confirmed ? 1 : !allChecked ? 2 : 3;
  const openIndex = open ? sendable.findIndex((i) => i.empNo === open) : -1;

  return (
    <>
      <Button size="sm" onClick={() => setRunOpen(true)} className="gap-1.5">
        <ClipboardCheck className="h-4 w-4" /> Payroll run
        {confirmed && reviewTotal > 0 && <span className="rounded-full bg-white/20 px-1.5 text-caption">{reviewDone}/{reviewTotal}</span>}
      </Button>
      <ResizableDrawer open={runOpen} onClose={() => setRunOpen(false)} title={`${MONTHS[month - 1]} ${year}`} subtitle={`Sent from ${mail?.payslipSender ?? "finance@enggclusterpune.com"}. Departments in scope: ${plan?.scope.length ? plan.scope.join(", ") : "all"}.`}
        headerAction={confirmed && conf?.required ? <Button write size="sm" variant="ghost" disabled={busy} onClick={() => confirm(true)}>Withdraw confirmation</Button> : undefined}>
    <div>
      <ol className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0 border-b border-border">
        <Step n={1} state={step > 1 ? "done" : "now"} title="Confirm payroll" text={step > 1 ? `Confirmed by ${conf?.confirmedBy ?? ""}${conf?.confirmedAt ? ` on ${new Date(conf.confirmedAt).toLocaleDateString("en-GB")}` : ""}` : "Builds every payslip"} />
        <Step n={2} state={step > 2 ? "done" : step === 2 ? "now" : "wait"} title="Check every payslip" text={confirmed ? `${reviewDone} of ${reviewTotal} checked` : "After confirming"} />
        <Step n={3} state={step === 3 ? "now" : "wait"} title="Send" text={step === 3 ? `${pending} ready to send` : "After every payslip is checked"} />
      </ol>

      <div className="space-y-4 p-4 md:p-5">
        {mail && !mail.configured && (
          <div className="flex gap-2 rounded-field border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-caption">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" /> <span>{mail.message}</span>
          </div>
        )}

        {loading && !plan && <div className="text-caption text-muted-foreground">Loading...</div>}

        {!confirmed && !loading && (
          <div className="flex flex-col items-start gap-3 rounded-field border border-border bg-muted/30 p-4">
            <p className="text-body text-foreground">Confirming builds a payslip for everyone from this month's attendance, leave and overtime. Nothing yet is emailed until you have checked them all.</p>
            <Button write disabled={busy || loading} onClick={() => confirm(false)}>
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Generating payslips...</> : "Confirm payroll and generate payslips"}
            </Button>
            <div className="flex justify-end"><Hint>Only the person set to confirm payroll in Policy Configuration can do this.</Hint></div>
          </div>
        )}

        {confirmed && plan && sendable.length === 0 && !loading && (
          <div className="text-body text-muted-foreground">No payslips can be sent for this month in the departments in scope.</div>
        )}

        {confirmed && sendable.length > 0 && (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-caption text-muted-foreground">
                <span>{allChecked ? "Every payslip has been checked." : "Open each payslip, look it over, and mark it as checked."}</span>
                <span className="font-mono">{reviewDone}/{reviewTotal}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${reviewTotal ? (reviewDone / reviewTotal) * 100 : 0}%` }} /></div>
            </div>

            <div className="overflow-hidden rounded-field border border-border">
              <div className="max-h-[28rem] overflow-y-auto divide-y divide-border">
                {sendable.map((i) => (
                  <button key={i.empNo} type="button" onClick={() => setOpen(i.empNo)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                    {i.reviewed ? <CheckCircle2 className="h-4 w-4 shrink-0 text-good" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-medium text-foreground">{i.name} <span className="text-caption font-normal text-muted-foreground">({i.empNo})</span></span>
                      <span className="block truncate text-caption text-muted-foreground">{i.department || "No department"} · {i.route === "INDIVIDUAL" ? i.recipient : `via ${i.recipient}`}</span>
                    </span>
                    {i.alreadySent && <Badge variant="success">Sent</Badge>}
                    <span className="text-right">
                      <span className="block font-mono text-body font-semibold text-foreground">{money(i.netPayable)}</span>
                      <span className="block text-caption text-muted-foreground">{i.paidDays} days paid</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {confirmed && plan && plan.blocked.length > 0 && (
          <div>
            <div className="mb-1 text-overline text-destructive">Cannot be sent ({plan.blocked.length})</div>
            <div className="divide-y divide-border rounded-field border border-destructive/30">
              {plan.blocked.map((i) => (
                <div key={i.empNo} className="flex flex-wrap gap-x-3 px-3 py-2 text-body">
                  <span className="font-medium">{i.name} ({i.empNo})</span><span className="text-caption text-muted-foreground">{i.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {confirmed && sendable.length > 0 && (
          <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4">
            <Button write disabled={busy || !canSend} onClick={() => send()}>
              <Mail className="h-4 w-4" /> {busy ? "Sending..." : `Send ${pending} payslip${pending === 1 ? "" : "s"}`}
            </Button>
            <label className="flex cursor-pointer items-center gap-2 text-caption">
              <Checkbox checked={resend} onCheckedChange={(c) => setResend(c === true)} /> Send again to people already sent
            </label>
            {!canSend && <span className="text-caption text-muted-foreground">{!mail?.configured ? "Email is not set up yet." : !allChecked ? `Check the remaining ${reviewTotal - reviewDone} payslip${reviewTotal - reviewDone === 1 ? "" : "s"} first.` : "Nothing left to send."}</span>}
          </div>
        )}

        {report && (
          <div className="rounded-field border border-border">
            <div className="border-b border-border px-3 py-2 text-body font-medium">Result: {report.sent} sent, {report.failed} failed, {report.skipped} skipped</div>
            {report.mails.map((m, i) => (
              <div key={i} className="flex gap-3 border-b border-border px-3 py-2 text-caption last:border-0">
                <Badge variant={m.ok ? "success" : "warning"}>{m.ok ? "Sent" : "Failed"}</Badge>
                <span className="min-w-0 flex-1 truncate">{m.recipient} ({m.count}): {m.subject}</span>
                {m.error && <span className="text-destructive">{m.error}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
      </ResizableDrawer>

      <ResizableDrawer open={!!open && openIndex >= 0} onClose={() => setOpen(null)} bodyScroll={false}
        title={openIndex >= 0 ? `${sendable[openIndex].name} (${sendable[openIndex].empNo})` : undefined}
        subtitle={openIndex >= 0 ? `${sendable[openIndex].department || "No department"} · ${money(sendable[openIndex].netPayable)} net · ${sendable[openIndex].paidDays} days paid · payslip ${openIndex + 1} of ${sendable.length}` : undefined}>
        {openIndex >= 0 && (
          <PayslipReview
            key={sendable[openIndex].empNo}
            item={sendable[openIndex]}
            month={month}
            year={year}
            onPrev={openIndex > 0 ? () => setOpen(sendable[openIndex - 1].empNo) : undefined}
            onNext={openIndex < sendable.length - 1 ? () => setOpen(sendable[openIndex + 1].empNo) : undefined}
            onChecked={async () => {
              const next = sendable.slice(openIndex + 1).find((x) => !x.reviewed) ?? sendable.find((x, k) => k !== openIndex && !x.reviewed);
              await load();
              setOpen(next ? next.empNo : null);
            }}
          />
        )}
      </ResizableDrawer>
    </>
  );
}

function Step({ n, state, title, text }: { n: number; state: "done" | "now" | "wait"; title: string; text: string }) {
  return (
    <li className={`flex items-start gap-3 px-4 py-3 md:px-5 ${state === "wait" ? "opacity-60" : ""}`}>
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption font-bold ${state === "done" ? "bg-good text-white" : state === "now" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
        {state === "done" ? <CheckCircle2 className="h-4 w-4" /> : n}
      </span>
      <span className="min-w-0">
        <span className="block text-body font-semibold text-foreground">{title}</span>
        <span className="block text-caption text-muted-foreground">{text}</span>
      </span>
    </li>
  );
}

/** One payslip as the PDF that will be emailed, with the control that marks it as checked. */
function PayslipReview({ item, month, year, onPrev, onNext, onChecked }: { item: PayslipMailItem; month: number; year: number; onPrev?: () => void; onNext?: () => void; onChecked: () => Promise<void> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const made = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const get = () => fetch(`${API_BASE}/payslips/pdf/${encodeURIComponent(item.empNo)}/${month}/${year}`, { credentials: "same-origin" });
        let res = await get();
        if (res.status === 401 && (await refreshOnce())) res = await get();
        if (!res.ok) throw new Error("no pdf");
        const u = URL.createObjectURL(await res.blob());
        made.current = u;
        if (live) setUrl(u); else URL.revokeObjectURL(u);
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; if (made.current) URL.revokeObjectURL(made.current); };
  }, [item.empNo, month, year]);

  async function mark() {
    setBusy(true);
    try {
      const r = await hrmsApi.reviewPayslip(month, year, item.empNo);
      if (!r.success) { notify.error(r.message || "We couldn't mark it checked just now. Please try again."); return; }
      await onChecked();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't mark it checked just now. Please try again."); } finally { setBusy(false); }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 rounded-field bg-muted/40 overflow-hidden">
        {url ? <iframe title={`Payslip ${item.name}`} src={`${url}#view=FitH&toolbar=0&navpanes=0`} className="h-full w-full border-0" />
          : failed ? <div className="p-6 text-body text-muted-foreground">The payslip could not be shown here (your own payslip for the current month is held until the 6th of next month). You can still mark it as checked.</div>
          : <div className="flex h-full items-center justify-center gap-2 text-caption text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Drawing the payslip...</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-5 py-3">
        <Button size="sm" variant="outline" disabled={!onPrev} onClick={onPrev}><ChevronLeft className="h-4 w-4" /> Previous</Button>
        <Button size="sm" variant="outline" disabled={!onNext} onClick={onNext}>Next <ChevronRight className="h-4 w-4" /></Button>
        <div className="flex-1" />
        {item.reviewed && <span className="flex items-center gap-1 text-caption text-good"><CheckCircle2 className="h-4 w-4" /> Checked</span>}
        <Button write size="sm" disabled={busy || (!url && !failed)} onClick={mark}>{busy ? "Saving..." : item.reviewed ? "Checked, go to next" : "Mark as checked"}</Button>
      </div>
    </div>
  );
}
