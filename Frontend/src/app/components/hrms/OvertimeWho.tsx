import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { canEditArea, getCurrentUser } from "../../utils/auth";
import { formatPayMonth } from "../../utils/payslipCalculator";
import { formatHM, parseHM } from "../../utils/hoursFormat";

interface Row { empNo: string; name: string; department: string | null; enabled: boolean; afterHours: number | null }

/** Finance chooses who is paid overtime, and after how many hours in a day it starts. */
export default function OvertimeWho({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const canEdit = canEditArea(getCurrentUser(), "payroll");

  const load = () => request<{ success: boolean; data: Row[] }>("/payroll/overtime").then((r) => setRows(r.data)).catch(() => setRows([]));
  useEffect(() => { if (open) void load(); }, [open]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? [])
      .filter((r) => !q || `${r.name} ${r.empNo} ${r.department ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.enabled) - Number(a.enabled));
  }, [rows, search]);

  const save = async (r: Row, enabled: boolean, afterHours: number) => {
    setBusy(r.empNo);
    try {
      const res = await request<{ success: boolean; stillCarrying: { payMonth: number; payYear: number }[] }>(`/payroll/overtime/${encodeURIComponent(r.empNo)}`, { method: "PUT", body: JSON.stringify({ enabled, afterHours }) });
      notify.success(`Overtime ${enabled ? "on" : "off"} for ${r.name}.`);
      if (res.stillCarrying?.length) {
        notify.error(`Saved payslips still showing overtime: ${res.stillCarrying.map((p) => formatPayMonth(p.payMonth, p.payYear)).join(", ")}. Generate them again to remove it.`);
      }
      await load();
      onChanged();
    } catch (e) {
      notify.error((e as { message?: string })?.message || "Could not save.");
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Clock className="h-4 w-4" /> Who gets overtime</Button>
      <ResizableDrawer open={open} onClose={() => setOpen(false)} title="Who gets overtime">
        <div className="space-y-3 p-4">
          <Input aria-label="Search people" placeholder="Search name or department" value={search} onChange={(e) => setSearch(e.target.value)} />
          {rows === null && <p className="py-6 text-center text-caption text-muted-foreground">Loading...</p>}
          <ul className="divide-y divide-border">
            {shown.map((r) => (
              <li key={r.empNo} className="flex min-h-14 items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body text-foreground">{r.name}</div>
                  <div className="truncate text-caption text-muted-foreground">{[r.department, r.empNo].filter(Boolean).join(" · ")}</div>
                </div>
                {r.enabled && (
                  <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
                    after
                    <Input aria-label={`Hours after which overtime starts for ${r.name}`} inputMode="decimal" key={r.afterHours ?? 8} defaultValue={formatHM(r.afterHours ?? 8)} disabled={!canEdit || busy === r.empNo} className="w-16 text-right"
                      onBlur={(e) => { const v = parseHM(e.target.value); if (v == null || v <= 0 || v > 24) { notify.error("Enter hours and minutes, like 8.30 for 8 hours 30 minutes."); e.target.value = formatHM(r.afterHours ?? 8); return; } if (Math.round(v * 60) !== Math.round((r.afterHours ?? 8) * 60)) void save(r, true, v); }} />
                    h.mm
                  </label>
                )}
                <Switch aria-label={`Overtime for ${r.name}`} checked={r.enabled} disabled={!canEdit || busy === r.empNo} onCheckedChange={(on) => void save(r, on, r.afterHours ?? 8)} />
              </li>
            ))}
          </ul>
        </div>
      </ResizableDrawer>
    </>
  );
}
