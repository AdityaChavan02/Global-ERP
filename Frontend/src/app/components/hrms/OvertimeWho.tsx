import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { GridTable } from "../ui/grid-table";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { canEditArea, getCurrentUser } from "../../utils/auth";
import { formatPayMonth } from "../../utils/payslipCalculator";
import { formatHM, parseHM } from "../../utils/hoursFormat";

interface Row { empNo: string; name: string; department: string | null; enabled: boolean; afterHours: number | null; fullDay: number }
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type SaveResult = { success: boolean; stillCarrying: { payMonth: number; payYear: number }[] };

/**
 * Finance chooses who is paid overtime, and after how many hours in a day it starts.
 * Tick one or more people to switch overtime on or off, or to give them all the same hours in one go;
 * or change a single person on their own row.
 */
export default function OvertimeWho({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulkHours, setBulkHours] = useState("8.00");
  const canEdit = canEditArea(getCurrentUser(), "payroll");

  const load = () => request<{ success: boolean; data: Row[] }>("/payroll/overtime").then((r) => setRows(r.data)).catch(() => setRows((prev) => prev ?? []));
  useEffect(() => { if (open) void load(); }, [open]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) => !q || `${r.name} ${r.empNo} ${r.department ?? ""}`.toLowerCase().includes(q));
  }, [rows, search]);

  const put = (empNo: string, enabled: boolean, afterHours: number, fullDay?: number) =>
    request<SaveResult>(`/payroll/overtime/${encodeURIComponent(empNo)}`, { method: "PUT", body: JSON.stringify({ enabled, afterHours, fullDay }) });

  const warn = (res: SaveResult[]) => {
    const months = new Map<string, { payMonth: number; payYear: number }>();
    res.forEach((r) => r?.stillCarrying?.forEach((m) => months.set(`${m.payYear}-${m.payMonth}`, m)));
    if (months.size) notify.error(`Saved payslips still showing overtime: ${[...months.values()].map((p) => formatPayMonth(p.payMonth, p.payYear)).join(", ")}. Generate them again to remove it.`);
  };

  /** One person, from their own row. */
  const saveOne = async (r: Row, enabled: boolean, afterHours: number, fullDay?: number) => {
    setBusy(true);
    try {
      warn([await put(r.empNo, enabled, afterHours, fullDay)]);
      notify.success(`Overtime ${enabled ? "on" : "off"} for ${r.name}.`);
      await load();
      onChanged();
    } catch (e) {
      notify.error((e as { message?: string })?.message || "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  /** Everyone ticked, with the same setting. */
  const saveMany = async (enabled: boolean, hours: number | null) => {
    const chosen = (rows ?? []).filter((r) => picked.includes(r.empNo));
    if (!chosen.length) return;
    setBusy(true);
    const done: SaveResult[] = [];
    let failed = 0;
    for (const r of chosen) {
      try { done.push(await put(r.empNo, enabled, hours ?? r.afterHours ?? 8)); } catch { failed++; }
    }
    warn(done);
    if (failed) notify.error(`${failed} of ${chosen.length} could not be saved.`);
    else notify.success(`${enabled ? "Overtime set" : "Overtime off"} for ${chosen.length} ${chosen.length === 1 ? "person" : "people"}.`);
    await load();
    onChanged();
    setBusy(false);
  };

  const hoursFromBox = () => {
    const v = parseHM(bulkHours);
    if (v == null || v <= 0 || v > 24) { notify.error("Enter hours and minutes, like 8.30 for 8 hours 30 minutes."); return null; }
    return v;
  };

  const columns: ColumnDef<Row, any>[] = [
    { id: "name", header: "Employee", accessorFn: (r) => r.name, cell: ({ row }) => (<div className="min-w-0"><div className="truncate font-medium text-foreground">{row.original.name}</div><div className="truncate text-caption text-muted-foreground">{[row.original.department, row.original.empNo].filter(Boolean).join(" · ")}</div></div>) },
    { id: "after", header: "Starts after (h.mm)", enableSorting: false, cell: ({ row }) => row.original.enabled ? (
      <Input aria-label={`Hours after which overtime starts for ${row.original.name}`} inputMode="decimal" key={row.original.afterHours ?? 8} defaultValue={formatHM(row.original.afterHours ?? 8)} disabled={!canEdit || busy} className="h-8 w-20 text-right"
        onBlur={(e) => { const r = row.original; const v = parseHM(e.target.value); if (v == null || v <= 0 || v > 24) { notify.error("Enter hours and minutes, like 8.30 for 8 hours 30 minutes."); e.target.value = formatHM(r.afterHours ?? 8); return; } if (Math.round(v * 60) !== Math.round((r.afterHours ?? 8) * 60)) void saveOne(r, true, v); }} />
    ) : <span className="text-muted-foreground">-</span> },
    { id: "fullDay", header: "All hours are overtime on", enableSorting: false, cell: ({ row }) => row.original.enabled ? (
      <select aria-label={`Day on which all hours are overtime for ${row.original.name}`} value={row.original.fullDay} disabled={!canEdit || busy} className="h-8 rounded-field border border-border bg-background px-2 text-body"
        onChange={(e) => { const r = row.original; void saveOne(r, true, r.afterHours ?? 8, Number(e.target.value)); }}>
        <option value={0}>No such day</option>
        {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
      </select>
    ) : <span className="text-muted-foreground">-</span> },
    { id: "on", header: "Overtime", accessorFn: (r) => Number(r.enabled), cell: ({ row }) => (
      <Switch aria-label={`Overtime for ${row.original.name}`} checked={row.original.enabled} disabled={!canEdit || busy} onCheckedChange={(on) => void saveOne(row.original, on, row.original.afterHours ?? 8)} />
    ) },
  ];

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} className="gap-1.5"><Clock className="h-4 w-4" /> Who gets overtime</Button>
      <ResizableDrawer open={open} onClose={() => setOpen(false)} title="Who gets overtime">
        <div className="space-y-3 p-4">
          <Input aria-label="Search people" placeholder="Search name or department" value={search} onChange={(e) => setSearch(e.target.value)} />
          {canEdit && picked.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-field bg-muted/60 px-3 py-2">
              <span className="text-body font-medium">{picked.length} selected</span>
              <span className="flex-1" />
              <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
                after
                <Input aria-label="Hours for everyone selected" inputMode="decimal" value={bulkHours} onChange={(e) => setBulkHours(e.target.value)} className="h-8 w-20 text-right" />
                h.mm
              </label>
              <Button size="sm" disabled={busy} onClick={() => { const h = hoursFromBox(); if (h != null) void saveMany(true, h); }}>Turn on with these hours</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void saveMany(false, null)}>Turn off</Button>
            </div>
          )}
          <GridTable<Row>
            data={shown}
            columns={columns}
            getRowId={(r) => r.empNo}
            loading={rows === null}
            emptyText="No one found."
            selectable={canEdit}
            selected={picked}
            onSelectedChange={setPicked}
          />
        </div>
      </ResizableDrawer>
    </>
  );
}
