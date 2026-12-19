import { useEffect, useState, useCallback } from "react";
import { request } from "../../services/apiClient";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { canEditArea, getCurrentUser } from "../../utils/auth";

interface Entry { ledger: string; amount: number; costCentres?: Record<string, number> }
interface Spec { key: string; date: string; narration: string; vtype: string; entries: Entry[] }
interface Out { id: string; company: string; key: string; spec: Spec; total: number; status: string; error: string | null; tally_guid: string | null; created_at: string; requested_by: number | null }
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const STATUS: Record<string, string> = { pending_approval: "Waiting for approval", approved: "Approved, waiting for the agent", sent: "Sent to Tally", failed: "Failed", rejected: "Rejected" };

export default function TallySend() {
  const edit = canEditArea(getCurrentUser(), "erp_modules");
  const [company, setCompany] = useState("");
  const [companies, setCompanies] = useState<string[]>([]);
  const [map, setMap] = useState<{ roles: { role: string; label: string; ledger: string }[]; ledgers: string[] }>({ roles: [], ledgers: [] });
  const [kind, setKind] = useState<"salary" | "payment" | "receipt">("salary");
  const [f, setF] = useState<Record<string, string>>({ month: "", gross: "", pf: "", esi: "", pt: "", date: "", party: "", bank: "", amount: "", narration: "" });
  const [dept, setDept] = useState<{ name: string; amount: string }[]>([{ name: "", amount: "" }]);
  const [preview, setPreview] = useState<{ spec?: Spec; problems: string[] } | null>(null);
  const [outbox, setOutbox] = useState<Out[]>([]);
  const [msg, setMsg] = useState("");
  const set = (k: string, v: string) => { setF((x) => ({ ...x, [k]: v })); setPreview(null); };

  const body = () => ({ company, type: kind, ...f, departments: Object.fromEntries(dept.filter((d) => d.name && d.amount).map((d) => [d.name, d.amount])) });
  const loadOut = useCallback(() => request<Out[]>("/erp/tally/outbox").then(setOutbox).catch((e) => setMsg(String(e.message ?? e))), []);
  useEffect(() => { request<{ company: string }[]>("/erp/tally/data/summary").then((c) => { const names = [...new Set(c.map((x) => x.company))]; setCompanies(names); setCompany((x) => x || names[0] || ""); }); loadOut(); const t = setInterval(loadOut, 15_000); return () => clearInterval(t); }, [loadOut]);
  useEffect(() => { if (company) request<typeof map>(`/erp/tally/mapping?company=${encodeURIComponent(company)}`).then(setMap).catch(() => undefined); }, [company]);

  const run = (p: Promise<unknown>, ok: string) => p.then(() => { setMsg(ok); loadOut(); }).catch((e) => setMsg(String(e.message ?? e)));
  const saveMap = () => run(request("/erp/tally/mapping", { method: "PUT", body: JSON.stringify({ company, map: Object.fromEntries(map.roles.map((r) => [r.role, r.ledger])) }) }), "Mapping saved.");
  const doPreview = () => request<{ spec?: Spec; problems: string[] }>("/erp/tally/outbox/preview", { method: "POST", body: JSON.stringify(body()) }).then(setPreview).catch((e) => setMsg(String(e.message ?? e)));
  const select = "h-9 rounded-md border bg-background px-2 text-sm";
  const field = (k: string, label: string, ph = "") => <label className="text-sm">{label}<Input className="mt-1" placeholder={ph} value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-semibold">Send to Tally</h1>
        <p className="text-sm text-muted-foreground">Check an entry, request it, have it approved, and the agent on the Tally PC posts it once. Nothing goes to Tally before approval.</p>
      </div>
      {msg && <p className="text-sm">{msg}</p>}
      {companies.length === 0 ? <p className="text-sm text-muted-foreground">No Tally company has synced yet.</p> : (
        <>
          <Card><CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2"><b>Ledger mapping</b><select className={select} value={company} onChange={(e) => setCompany(e.target.value)}>{companies.map((c) => <option key={c}>{c}</option>)}</select></div>
            <p className="text-sm text-muted-foreground">Which of this company's Tally ledgers plays each role. Salary entries use these.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {map.roles.map((r) => (
                <label key={r.role} className="text-sm">{r.label}
                  <select className={`${select} mt-1 w-full`} value={r.ledger} disabled={!edit} onChange={(e) => setMap((m) => ({ ...m, roles: m.roles.map((x) => (x.role === r.role ? { ...x, ledger: e.target.value } : x)) }))}>
                    <option value="">Choose a ledger</option>{map.ledgers.map((l) => <option key={l}>{l}</option>)}
                  </select>
                </label>
              ))}
            </div>
            {edit && <Button size="sm" onClick={saveMap}>Save mapping</Button>}
          </CardContent></Card>

          {edit && (
            <Card><CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2"><b>New entry</b>
                {(["salary", "payment", "receipt"] as const).map((k) => <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => { setKind(k); setPreview(null); }}>{k === "salary" ? "Monthly salary" : k === "payment" ? "Payment" : "Receipt"}</Button>)}
              </div>
              {kind === "salary" ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-5">{field("month", "Month", "2026-12")}{field("gross", "Gross salary")}{field("pf", "PF")}{field("esi", "ESI")}{field("pt", "Professional tax")}</div>
                  <div className="space-y-1">
                    <p className="text-sm">Split by cost centre (must add up to gross; leave empty for none)</p>
                    {dept.map((d, i) => (
                      <div key={i} className="flex gap-2">
                        <Input placeholder="Cost centre name as in Tally" value={d.name} onChange={(e) => { setDept(dept.map((x, j) => (j === i ? { ...x, name: e.target.value } : x))); setPreview(null); }} />
                        <Input className="w-40" placeholder="Amount" value={d.amount} onChange={(e) => { setDept(dept.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x))); setPreview(null); }} />
                      </div>
                    ))}
                    <Button size="sm" variant="outline" onClick={() => setDept([...dept, { name: "", amount: "" }])}>Add a cost centre</Button>
                  </div>
                </>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">{field("date", "Date (YYYYMMDD)", "20261231")}{field("amount", "Amount")}{field("party", "Party ledger")}{field("bank", "Bank ledger")}{field("narration", "Narration")}</div>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={doPreview}>Check</Button>
                <Button size="sm" disabled={!preview?.spec || preview.problems.length > 0} onClick={() => run(request("/erp/tally/outbox", { method: "POST", body: JSON.stringify(body()) }).then(() => setPreview(null)), "Requested. It now waits for approval.")}>Request approval</Button>
              </div>
              {preview && (
                <div className="rounded-md border p-3 text-sm">
                  {preview.problems.map((p) => <p key={p} className="text-destructive">{p}</p>)}
                  {preview.spec && <>
                    <p className="mb-1 text-muted-foreground">{preview.spec.vtype} on {preview.spec.date} · {preview.spec.narration}</p>
                    {preview.spec.entries.map((e, i) => <p key={i} className="flex justify-between"><span>{e.amount > 0 ? "Dr" : "Cr"} {e.ledger}</span><span className="tabular-nums">{inr(Math.abs(e.amount))}</span></p>)}
                  </>}
                </div>
              )}
            </CardContent></Card>
          )}

          <Card><CardContent className="space-y-2 p-4">
            <b>Requests</b>
            {outbox.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
            {outbox.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm">
                <div><b>{o.spec.narration}</b> <span className="text-muted-foreground">· {o.spec.vtype} · {o.company} · {inr(o.total)}</span>{o.error && <p className="text-destructive">{o.error}</p>}</div>
                <div className="flex items-center gap-2">
                  <Badge variant={o.status === "sent" ? "default" : "outline"}>{STATUS[o.status] ?? o.status}</Badge>
                  {edit && o.status === "pending_approval" && <>
                    <Button size="sm" onClick={() => run(request(`/erp/tally/outbox/${o.id}/decide`, { method: "POST", body: JSON.stringify({ approve: true }) }), "Approved.")}>Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => run(request(`/erp/tally/outbox/${o.id}/decide`, { method: "POST", body: JSON.stringify({ approve: false }) }), "Rejected.")}>Reject</Button>
                  </>}
                </div>
              </div>
            ))}
          </CardContent></Card>
        </>
      )}
    </div>
  );
}
