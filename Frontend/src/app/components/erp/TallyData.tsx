import { useEffect, useState } from "react";
import { request } from "../../services/apiClient";
import { Input } from "../ui/input";
import { Button } from "../ui/button";

interface Count { company: string; kind: string; n: number; changed: string }
interface Row { guid: string; name: string | null; voucher_date: string | null; payload: Record<string, any>; changed_at: string }

const TABS = [["Voucher", "Vouchers"], ["Ledger", "Ledgers"], ["StockItem", "Stock items"], ["Group", "Groups"], ["CostCentre", "Cost centres"]] as const;
const txt = (v: any): string => (v && typeof v === "object" ? String(v._ ?? "") : v == null ? "" : String(v));
const list = (v: any): any[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
// A voucher's value: what is credited (the entries add up to zero, so this is half the movement).
const amount = (p: Record<string, any>) => list(p["ALLLEDGERENTRIES.LIST"] ?? p["LEDGERENTRIES.LIST"]).reduce((a, e) => a + Math.max(0, +txt(e.AMOUNT) || 0), 0);
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PAGE = 50;

export default function TallyData() {
  const [counts, setCounts] = useState<Count[]>([]);
  const [company, setCompany] = useState("");
  const [kind, setKind] = useState<string>("Voucher");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; rows: Row[] }>({ total: 0, rows: [] });
  const [err, setErr] = useState("");

  useEffect(() => { request<Count[]>("/erp/tally/data/summary").then((c) => { setCounts(c); setCompany((x) => x || c[0]?.company || ""); }).catch((e) => setErr(String(e.message ?? e))); }, []);
  useEffect(() => { setPage(0); }, [company, kind, q]);
  useEffect(() => {
    if (!company) return;
    const t = setTimeout(() => request<{ total: number; rows: Row[] }>(`/erp/tally/data/${kind}?company=${encodeURIComponent(company)}&q=${encodeURIComponent(q)}&limit=${PAGE}&offset=${page * PAGE}`).then(setData).catch((e) => setErr(String(e.message ?? e))), 250);
    return () => clearTimeout(t);
  }, [company, kind, q, page]);

  const companies = [...new Set(counts.map((c) => c.company))];
  const n = (k: string) => counts.find((c) => c.company === company && c.kind === k)?.n ?? 0;
  const last = counts.filter((c) => c.company === company).map((c) => c.changed).sort().pop();

  return (
    <div className="mx-auto max-w-6xl space-y-3 p-4">
      <div>
        <h1 className="text-xl font-semibold">Tally data</h1>
        <p className="text-sm text-muted-foreground">A read-only copy of what the Tally agent has sent. {last ? `Last change: ${new Date(last).toLocaleString()}` : ""}</p>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {companies.length === 0 && !err && <p className="text-sm text-muted-foreground">Nothing has been sent yet. Pair the agent on Tally connection, then run a sync.</p>}
      {companies.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={company} onChange={(e) => setCompany(e.target.value)}>{companies.map((c) => <option key={c}>{c}</option>)}</select>
            {TABS.map(([k, label]) => <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)}>{label} ({n(k)})</Button>)}
            <Input className="ml-auto w-56" placeholder="Search name, party, narration" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left"><tr>{(kind === "Voucher" ? ["Date", "Type", "No.", "Party", "Amount", "Narration"] : kind === "Ledger" ? ["Name", "Group", "Opening balance"] : ["Name", "Parent / unit"]).map((h) => <th key={h} className={`px-3 py-2 ${h === "Amount" || h === "Opening balance" ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
              <tbody>
                {data.rows.map((r) => kind === "Voucher" ? (
                  <tr key={r.guid} className="border-t"><td className="px-3 py-2 whitespace-nowrap">{r.voucher_date?.slice(0, 10)}</td><td className="px-3 py-2">{txt(r.payload.VOUCHERTYPENAME)}</td><td className="px-3 py-2">{txt(r.payload.VOUCHERNUMBER)}</td><td className="px-3 py-2">{txt(r.payload.PARTYLEDGERNAME)}</td><td className="px-3 py-2 text-right tabular-nums">{inr(amount(r.payload))}</td><td className="px-3 py-2 max-w-xs truncate">{txt(r.payload.NARRATION)}</td></tr>
                ) : kind === "Ledger" ? (
                  <tr key={r.guid} className="border-t"><td className="px-3 py-2">{r.name}</td><td className="px-3 py-2">{txt(r.payload.PARENT)}</td><td className="px-3 py-2 text-right tabular-nums">{txt(r.payload.OPENINGBALANCE) ? inr(+txt(r.payload.OPENINGBALANCE) || 0) : ""}</td></tr>
                ) : (
                  <tr key={r.guid} className="border-t"><td className="px-3 py-2">{r.name}</td><td className="px-3 py-2">{txt(r.payload.PARENT) || txt(r.payload.BASEUNITS)}</td></tr>
                ))}
                {data.rows.length === 0 && <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={6}>Nothing here.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.total} found</span>
            <span className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>Page {page + 1}<Button size="sm" variant="outline" disabled={(page + 1) * PAGE >= data.total} onClick={() => setPage(page + 1)}>Next</Button></span>
          </div>
        </>
      )}
    </div>
  );
}
