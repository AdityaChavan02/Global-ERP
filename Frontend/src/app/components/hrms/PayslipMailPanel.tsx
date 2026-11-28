import { useCallback, useEffect, useState } from "react";
import { Mail, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";
import { notify } from "../ui/notify";
import { hrmsApi, PayslipMailPlan } from "../../services/hrmsApi";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Email the month's payslips. Shows exactly who gets what before anything is sent: people with their own email get
 * their own mail; people without one (and all contract workers) are grouped into one mail per department mailbox.
 * Payroll must be confirmed first (by the person set in Policy Configuration).
 */
export default function PayslipMailPanel({ month, year }: { month: number; year: number }) {
  const [plan, setPlan] = useState<PayslipMailPlan | null>(null);
  const [mail, setMail] = useState<{ configured: boolean; message: string; payslipSender: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [resend, setResend] = useState(false);
  const [report, setReport] = useState<{ sent: number; failed: number; skipped: number; mails: { kind: string; recipient: string; subject: string; count: number; ok: boolean; error?: string }[] } | null>(null);

  const load = useCallback(async () => {
    if (!month || !year) return;
    setLoading(true);
    try {
      const r = await hrmsApi.getPayslipMailPlan(month, year);
      setPlan(r.plan);
      setMail(r.mail);
    } catch (e) {
      setPlan(null);
      notify.error(e instanceof Error ? e.message : "Could not work out who gets which payslip.");
    } finally {
      setLoading(false);
    }
  }, [month, year]);
  useEffect(() => { load(); }, [load]);

  async function confirm(undo = false) {
    setBusy(true);
    try {
      if (undo) await hrmsApi.unconfirmPayroll(month, year); else await hrmsApi.confirmPayroll(month, year);
      notify.success(undo ? "Confirmation withdrawn." : "Payroll confirmed.");
      await load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not do that.");
    } finally {
      setBusy(false);
    }
  }

  async function send(empNos?: string[]) {
    const who = empNos?.length === 1 ? "this payslip" : "all the payslips shown";
    if (!window.confirm(`Send ${who} by email now? Payslips already sent are skipped unless "send again" is ticked.`)) return;
    setBusy(true);
    setReport(null);
    try {
      const r = await hrmsApi.sendPayslipMail({ month, year, empNos, resend });
      if (r.message && !r.report?.mails?.length) {
        notify.error(r.message);
      } else if (r.report) {
        setReport(r.report);
        if (r.report.failed > 0) notify.error(`${r.report.failed} payslip(s) could not be sent. See the list below.`);
        else notify.success(`Sent ${r.report.sent} payslip(s).`);
      }
      await load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  const conf = plan?.confirmation;
  const canSend = !!plan && (!conf?.required || conf.confirmed) && !!mail?.configured;
  const pending = plan ? plan.items.filter((i) => i.route !== "BLOCKED" && (resend || !i.alreadySent)).length : 0;

  return (
    <div className="bg-card rounded-card border border-border overflow-hidden mt-6">
      <div className="px-4 py-3 border-b border-border flex flex-wrap items-center gap-3">
        <Mail className="h-4 w-4 text-primary" />
        <div className="flex-1 min-w-48">
          <h4 className="text-body font-bold text-foreground">Email payslips for {MONTHS[month - 1]} {year}</h4>
          <p className="text-caption text-muted-foreground">
            From {mail?.payslipSender ?? "finance@enggclusterpune.com"}. Departments in scope: {plan?.scope.length ? plan.scope.join(", ") : "all"}.
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={load} disabled={loading || busy}><RefreshCw className="h-3.5 w-3.5 mr-1" />Refresh</Button>
      </div>

      <div className="p-4 space-y-4">
        {mail && !mail.configured && (
          <div className="rounded-field border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-caption flex gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" /> <span>{mail.message}</span>
          </div>
        )}

        {conf && conf.required && (
          <div className="flex flex-wrap items-center gap-3 rounded-field border border-border px-3 py-2">
            {conf.confirmed ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-good" />
                <span className="text-body">Payroll confirmed by {conf.confirmedBy} on {conf.confirmedAt ? new Date(conf.confirmedAt).toLocaleDateString("en-GB") : ""}.</span>
                <Button write size="sm" variant="outline" disabled={busy} onClick={() => confirm(true)}>Withdraw</Button>
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span className="text-body flex-1">Payroll is not confirmed yet. Payslips cannot be emailed until Finance and Compliance confirms it.</span>
                <Button write size="sm" disabled={busy || loading} onClick={() => confirm(false)}>Confirm payroll</Button>
              </>
            )}
          </div>
        )}

        {loading && <div className="text-caption text-muted-foreground">Working out who gets which payslip...</div>}
        {plan && !loading && plan.items.length === 0 && (
          <div className="text-body text-muted-foreground">No payslips for this month in the departments in scope. Generate the payslips first.</div>
        )}

        {plan && plan.individual.length > 0 && (
          <div>
            <div className="text-overline text-muted-foreground mb-1">Each on their own email ({plan.individual.length})</div>
            <div className="divide-y divide-border border border-border rounded-field">
              {plan.individual.map((i) => (
                <div key={i.empNo} className="flex items-center gap-3 px-3 py-2 text-body">
                  <span className="font-medium flex-1 min-w-0 truncate">{i.name} <span className="text-caption text-muted-foreground">({i.empNo})</span></span>
                  <span className="text-caption text-muted-foreground truncate">{i.recipient}</span>
                  {i.alreadySent && <Badge variant="success">Sent</Badge>}
                  <Button write size="xs" variant="outline" disabled={busy || !canSend} onClick={() => send([i.empNo])}>Send only this</Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {plan && plan.departments.map((g) => (
          <div key={g.email}>
            <div className="text-overline text-muted-foreground mb-1">One email to {g.email}: {g.department} ({g.items.length} payslips attached)</div>
            <div className="border border-border rounded-field px-3 py-2 text-body flex flex-wrap gap-x-4 gap-y-1">
              {g.items.map((i) => (
                <span key={i.empNo} className="whitespace-nowrap">
                  {i.name} <span className="text-caption text-muted-foreground">({i.empNo}{i.contractWorker ? ", contract" : ""})</span>
                  {i.alreadySent && <span className="text-caption text-good"> sent</span>}
                </span>
              ))}
            </div>
          </div>
        ))}

        {plan && plan.blocked.length > 0 && (
          <div>
            <div className="text-overline text-destructive mb-1">Cannot be sent ({plan.blocked.length})</div>
            <div className="border border-destructive/30 rounded-field divide-y divide-border">
              {plan.blocked.map((i) => (
                <div key={i.empNo} className="px-3 py-2 text-body flex gap-3">
                  <span className="font-medium">{i.name} ({i.empNo})</span><span className="text-caption text-muted-foreground">{i.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {plan && plan.items.length > 0 && (
          <div className="flex flex-wrap items-center gap-4">
            <Button write disabled={busy || !canSend || pending === 0} onClick={() => send()}>{busy ? "Sending..." : `Send ${pending} payslip${pending === 1 ? "" : "s"}`}</Button>
            <label className="flex items-center gap-2 text-caption cursor-pointer">
              <Checkbox checked={resend} onCheckedChange={(c) => setResend(c === true)} /> Send again to people already sent
            </label>
            {!canSend && <span className="text-caption text-muted-foreground">{!mail?.configured ? "Email is not set up yet." : "Confirm payroll first."}</span>}
          </div>
        )}

        {report && (
          <div className="rounded-field border border-border">
            <div className="px-3 py-2 text-body font-medium border-b border-border">Result: {report.sent} sent, {report.failed} failed, {report.skipped} skipped</div>
            {report.mails.map((m, i) => (
              <div key={i} className="px-3 py-2 text-caption flex gap-3 border-b border-border last:border-0">
                <Badge variant={m.ok ? "success" : "warning"}>{m.ok ? "Sent" : "Failed"}</Badge>
                <span className="flex-1 min-w-0 truncate">{m.recipient} ({m.count}): {m.subject}</span>
                {m.error && <span className="text-destructive">{m.error}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
