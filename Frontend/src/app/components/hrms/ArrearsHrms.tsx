import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { GridTable } from "../ui/grid-table";
import { hrmsApi, ArrearsResponse, ArrearsRow } from "../../services/hrmsApi";

/**
 * Arrears: weekly-off days that people worked. They come straight from attendance, counted for the financial year
 * (April to March), and are used up against absences, half days cut for lateness and weekly offs lost to the sandwich
 * rule. Nothing is added by hand here.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const n2 = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function ArrearsHrms({ search = "", department = "ALL", onPerson, onData, controlsSlot }: { controlsSlot?: HTMLElement | null; search?: string; department?: string; onPerson?: (empNo: string) => void; onData?: (d: ArrearsResponse | null) => void }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState<ArrearsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    hrmsApi.getArrears(month, year)
      .then((r) => { if (live) { setData(r); onData?.(r); } })
      .catch(() => { if (live) setData((prev) => prev); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => (department === "ALL" || r.department === department) && (!q || r.name.toLowerCase().includes(q) || r.empNo.toLowerCase().includes(q)));
  }, [data, search, department]);

  const num = (h: string, f: (r: ArrearsRow) => number, bold = false): ColumnDef<ArrearsRow, any> => ({ id: h, header: h, accessorFn: f, cell: ({ getValue }) => <span className={`tabular-nums ${bold ? "font-semibold" : ""}`}>{n2(getValue() as number)}</span> });
  const columns: ColumnDef<ArrearsRow, any>[] = [
    { id: "name", header: "Employee", accessorFn: (r) => r.name, cell: ({ row }) => (<div><div className="font-medium text-foreground">{row.original.name}</div><div className="text-caption text-muted-foreground">{row.original.empNo}</div></div>) },
    num("Brought forward", (r) => r.opening),
    num("Earned this month", (r) => r.earned),
    num("Days lost this month", (r) => r.absences),
    num("Adjusted", (r) => r.adjusted),
    { id: "Loss of pay left", header: "Loss of pay left", accessorFn: (r) => r.absences - r.adjusted, cell: ({ getValue }) => { const v = getValue() as number; return <span className={`tabular-nums ${v > 0 ? "font-semibold text-destructive" : ""}`}>{n2(v)}</span>; } },
    num("Arrears left", (r) => r.closing, true),
  ];

  const years = [now.getFullYear() - 1, now.getFullYear()];
  return (
    <div className="space-y-3">
      {controlsSlot && createPortal(
        <div className="flex gap-2">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
            <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>, controlsSlot)}
      <GridTable<ArrearsRow> data={rows} columns={columns} getRowId={(r) => r.empNo} loading={loading} emptyText="No one to show." onRowClick={onPerson ? (r) => onPerson(r.empNo) : undefined} storageKey="leave-arrears" />
    </div>
  );
}
