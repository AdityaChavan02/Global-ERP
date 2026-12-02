import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { hrmsApi, LeaveSheet } from "../../services/hrmsApi";
import { useIsMobile } from "../ui/use-mobile";
import LeaveSheetPhone from "./LeaveSheetPhone";

/**
 * The HR leave sheet: leave generated and utilised in each month of the financial year, the
 * previous year's leave brought forward, and the balance. Same layout HR keeps in Excel.
 */

const fmt = (n: number) => (n === 0 ? "" : Number.isInteger(n) ? String(n) : n.toFixed(1));
const fmtDate = (iso: string | null) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

export default function LeaveSheetHrms() {
  const [fy, setFy] = useState<number | undefined>(undefined);
  const [sheet, setSheet] = useState<LeaveSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const phone = useIsMobile();

  useEffect(() => {
    let live = true;
    setLoading(true);
    hrmsApi
      .getLeaveSheet(fy)
      .then((r) => { if (live) setSheet(r.data ?? null); })
      .catch(() => { if (live) setSheet(null); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [fy]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!sheet) return [];
    return sheet.rows.filter((r) => !q || r.name.toLowerCase().includes(q) || r.empNo.toLowerCase().includes(q) || (r.department ?? "").toLowerCase().includes(q));
  }, [sheet, search]);

  const thisFy = sheet?.fyStart ?? new Date().getFullYear();
  const yearOptions = [thisFy - 1, thisFy, thisFy + 1];
  const th = "px-2 py-2 text-center text-caption font-semibold whitespace-nowrap border-b border-border";
  const td = "px-2 py-1.5 text-center text-label tabular-nums whitespace-nowrap";

  return (
    <Card className="border-border min-w-0 max-w-full">
      <CardContent className="pt-6">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div>
            <div className="text-overline text-muted-foreground mb-1">Leave sheet</div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search by name, employee no. or department..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
            </div>
          </div>
          <div>
            <div className="text-overline text-muted-foreground mb-1">Financial year</div>
            <Select value={String(thisFy)} onValueChange={(v) => setFy(Number(v))}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}-{String((y + 1) % 100).padStart(2, "0")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {phone ? (
          loading || !sheet ? <p className="py-8 text-center text-muted-foreground">{loading ? "Loading..." : "Could not load."}</p>
          : rows.length === 0 ? <p className="py-8 text-center text-muted-foreground">No employees found.</p>
          : <LeaveSheetPhone sheet={sheet} rows={rows} />
        ) : (<>
        <div className="mb-2 flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => scroller.current?.scrollBy({ left: -500, behavior: "smooth" })}>← Earlier</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => scroller.current?.scrollBy({ left: 500, behavior: "smooth" })}>Later →</Button>
        </div>
        <div ref={scroller} className="w-full max-w-full overflow-x-scroll border border-border rounded-md" style={{ maxWidth: "100%" }}>
          <table className="border-collapse text-label min-w-max">
            <thead className="bg-muted">
              <tr>
                <th rowSpan={2} className={`${th} text-left sticky left-0 bg-muted z-10`}>Emp no.</th>
                <th rowSpan={2} className={`${th} text-left sticky left-[72px] bg-muted z-10`}>Name</th>
                <th rowSpan={2} className={th}>Joining date</th>
                <th rowSpan={2} className={th}>Working year</th>
                <th colSpan={13} className={`${th} bg-rose-100/60 dark:bg-rose-900/20`}>Generated leave</th>
                <th colSpan={13} className={`${th} bg-emerald-100/60 dark:bg-emerald-900/20`}>Utilised leave</th>
                <th rowSpan={2} className={`${th} border-l-2 border-border`}>{sheet?.rows[0]?.previousYearLabel ?? "Previous"}<br />previous year</th>
                <th rowSpan={2} className={th}>{sheet?.rows[0]?.thisYearLabel ?? "This"}<br />this year</th>
                <th rowSpan={2} className={th}>Previous +<br />this year</th>
                <th rowSpan={2} className={`${th} bg-amber-100/60 dark:bg-amber-900/20`}>Total balance</th>
              </tr>
              <tr>
                {sheet?.months.map((m) => <th key={`g${m.month}`} className={th}>{m.label}</th>)}
                <th className={`${th} bg-amber-100/60 dark:bg-amber-900/20`}>Total</th>
                {sheet?.months.map((m) => <th key={`u${m.month}`} className={th}>{m.label}</th>)}
                <th className={`${th} bg-amber-100/60 dark:bg-amber-900/20`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={34} className="text-center text-muted-foreground py-8">Loading...</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={34} className="text-center text-muted-foreground py-8">No employees found.</td></tr>
              )}
              {!loading && rows.map((r) => (
                <tr key={r.empNo} className="hover:bg-muted/60 border-b border-border/60">
                  <td className={`${td} text-left font-mono text-muted-foreground sticky left-0 bg-card z-10`}>{r.empNo}</td>
                  <td className={`${td} text-left font-medium text-foreground sticky left-[72px] bg-card z-10`}>{r.name}</td>
                  <td className={td}>{fmtDate(r.joiningDate)}</td>
                  <td className={td}>{r.workingYears ?? "-"}</td>
                  {r.generated.map((v, i) => <td key={`g${i}`} className={td}>{fmt(v)}</td>)}
                  <td className={`${td} font-semibold`}>{r.generatedTotal}</td>
                  {r.utilised.map((v, i) => <td key={`u${i}`} className={td}>{fmt(v)}</td>)}
                  <td className={`${td} font-semibold`}>{r.utilisedTotal}</td>
                  <td className={`${td} border-l-2 border-border`}>{r.previousYear}</td>
                  <td className={td}>{r.thisYear}</td>
                  <td className={td}>{r.previousPlusThis}</td>
                  <td className={`${td} font-semibold ${r.balance < 0 ? "text-destructive" : "text-foreground"}`}>{r.balance}</td>
                </tr>
              ))}
            </tbody>
            {!loading && sheet && rows.length > 0 && (
              <tfoot className="bg-muted font-semibold">
                <tr>
                  <td className={`${td} text-left`} colSpan={4}>Total</td>
                  {sheet.totals.generated.map((v, i) => <td key={`tg${i}`} className={td}>{fmt(v)}</td>)}
                  <td className={td}>{sheet.totals.generatedTotal}</td>
                  {sheet.totals.utilised.map((v, i) => <td key={`tu${i}`} className={td}>{fmt(v)}</td>)}
                  <td className={td}>{sheet.totals.utilisedTotal}</td>
                  <td className={`${td} border-l-2 border-border`} colSpan={3}></td>
                  <td className={td}>{sheet.totals.balance}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        </>)}
      </CardContent>
    </Card>
  );
}
