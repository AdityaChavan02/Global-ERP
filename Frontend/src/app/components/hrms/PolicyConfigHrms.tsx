import { getCurrentUser } from "../../utils/auth";
import { renderCell } from "../ui/cell";
import { WriteButton } from "../ui/view-only";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { useEffect, useMemo, useState } from "react";
import {
  Trash2, ChevronLeft, ChevronRight, CalendarDays, Fingerprint, Clock3, Landmark, Wallet, DoorOpen, BellRing,
  AlertTriangle, SlidersHorizontal, Timer, Mail, type LucideIcon,
} from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { useReactTable, getCoreRowModel, flexRender, type ColumnDef } from "@tanstack/react-table";
import { usePeople } from "../../utils/reportingManager";
import { notify } from "../ui/notify";
import { hrmsApi, PolicyConfigRow, Holiday, HolidayType } from "../../services/hrmsApi";
import { fieldMeta, CONTROLLED_BY, isSwitchKey } from "../../config/policyFieldMeta";
import DepartmentEmailsCard from "./DepartmentEmailsCard";
import PhonePunchAdminHrms from "./PhonePunchAdminHrms";

import { askConfirm } from "../ui/confirm-dialog";
const HOLIDAY_TYPE_BADGE: Record<HolidayType, "default" | "secondary" | "success"> = {
  GOVT: "default",
  OPTIONAL: "secondary",
  COMPANY: "success",
};

const CATEGORY_LABELS: Record<string, string> = {
  leave: "Leave",
  attendance: "Attendance Rules",
  shift: "Shift Timings by Class",
  statutory: "PF, ESI and Statutory",
  ctc: "Salary Calculation",
  notice_period: "Notice Period",
  notification: "Reminders and Notifications",
  grievance: "Issue Resolution",
  payroll: "Payroll",
  bonus: "Diwali Bonus",
  holiday: "Holiday Settings",
  mail: "Email",
  access: "Access administrator",
  biometric: "Biometric Device",
};

const CATEGORY_ICON: Record<string, LucideIcon> = {
  leave: CalendarDays,
  attendance: Clock3,
  shift: Timer,
  statutory: Landmark,
  ctc: Wallet,
  notice_period: DoorOpen,
  notification: BellRing,
  grievance: AlertTriangle,
  mail: Mail,
  biometric: Fingerprint,
};

function categoryOf(key: string): string {
  if (key.startsWith("attendance.class.")) return "shift";
  if (key === "payroll.pf.enabled") return "statutory";
  return key.split(".")[0];
}

function slugify(label: string): string {
  return `cat-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

type Kind = "boolean" | "number" | "array" | "string";
function valueKind(value: unknown): Kind {
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return "number";
  if (Array.isArray(value)) return "array";
  return "string";
}

const asText = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v ?? ""));

export default function PolicyConfigHrms() {
  const [rows, setRows] = useState<PolicyConfigRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<string>("holidays");
  const [error, setError] = useState<string | null>(null);
  // Everything typed or switched since the last save: text as typed (parsed on Save), booleans/choices as chosen.
  const [edits, setEdits] = useState<Record<string, string | boolean>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // Pay and attendance settings must say from which date they apply; payslips from that month are worked out again.
  const [asking, setAsking] = useState<{ changes: { key: string; value: unknown; label: string }[] } | null>(null);
  const [appliesFrom, setAppliesFrom] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; });
  const [includeConfirmed, setIncludeConfirmed] = useState(false);
  const { people } = usePeople(true);

  // Holiday calendar: HR adds every holiday themselves.
  // A financial year runs April to March; holidayYear is the year it starts in.
  const [holidayYear, setHolidayYear] = useState(() => { const d = new Date(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; });
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidaysLoading, setHolidaysLoading] = useState(true);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayType, setHolidayType] = useState<HolidayType>("GOVT");
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);

  async function loadHolidays(year: number) {
    setHolidaysLoading((v) => v);
    try {
      const [a, b] = await Promise.all([hrmsApi.listHolidays(year), hrmsApi.listHolidays(year + 1)]);
      const from = `${year}-04-01`, to = `${year + 1}-03-31`;
      const all = [...(a.data ?? []), ...(b.data ?? [])].filter((h) => h.date.slice(0, 10) >= from && h.date.slice(0, 10) <= to);
      setHolidays(all.sort((x, y) => x.date.localeCompare(y.date)));
    } catch (e) {
      console.error("Failed to load holidays", e);
    } finally {
      setHolidaysLoading(false);
    }
  }
  useEffect(() => { loadHolidays(holidayYear); }, [holidayYear]);

  const fyText = `April ${holidayYear} to March ${holidayYear + 1}`;

  async function addHoliday() {
    const name = holidayName.trim().replace(/\s+/g, " ");
    if (!name || !holidayDate) { setHolidayError("Type the holiday name and pick a date."); return; }
    if (holidayDate < `${holidayYear}-04-01` || holidayDate > `${holidayYear + 1}-03-31`) {
      setHolidayError(`That date is outside ${fyText}. Change the year above, or pick a date inside it.`);
      return;
    }
    if (holidays.some((h) => h.date.slice(0, 10) === holidayDate)) {
      setHolidayError("There is already a holiday on that date. Remove it first if you want to replace it.");
      return;
    }
    setAddingHoliday(true);
    setHolidayError(null);
    try {
      await hrmsApi.createHoliday({ date: holidayDate, name, type: holidayType });
      setHolidayName(""); setHolidayDate(""); setHolidayType("GOVT");
      await loadHolidays(holidayYear);
    } catch (e) {
      setHolidayError(e instanceof Error ? e.message : "We couldn't add holiday just now. Please try again.");
    } finally {
      setAddingHoliday(false);
    }
  }

  async function removeHoliday(h: Holiday) {
    if (!(await askConfirm(`Remove "${h.name}"? Attendance and payroll for that day will treat it as a working day.`))) return;
    setHolidays((prev) => prev.filter((x) => x.id !== h.id));
    try {
      await hrmsApi.deleteHoliday(h.id);
    } catch (e) {
      console.error("We couldn't remove holiday just now. Please try again.", e);
      await loadHolidays(holidayYear);
    }
  }

  async function load(silent = false) {
    if (!silent) setLoading((v) => v);
    setError(null);
    try {
      const res = await hrmsApi.listPolicyConfig();
      setRows(res.data ?? []);
    } catch (e: any) {
      setError(e?.message ?? "We couldn't load policy configuration just now. Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);

  /** The value shown for a setting: what was edited if anything, else the saved one. */
  function current(row: PolicyConfigRow): unknown {
    return row.key in edits ? edits[row.key] : row.value;
  }
  const switchOn = (switchKey: string): boolean => {
    const r = byKey.get(switchKey);
    if (!r) return true;
    return (switchKey in edits ? edits[switchKey] : r.value) !== false;
  };

  const grouped = useMemo(() => {
    const map = new Map<string, { prefix: string; label: string; icon: LucideIcon; rows: PolicyConfigRow[] }>();
    for (const row of rows) {
      if (row.key === "holiday.auto_seeded_years") continue;
      const prefix = categoryOf(row.key);
      const label = CATEGORY_LABELS[prefix] ?? prefix;
      if (!map.has(prefix)) map.set(prefix, { prefix, label, icon: CATEGORY_ICON[prefix] ?? SlidersHorizontal, rows: [] });
      map.get(prefix)!.rows.push(row);
    }
    for (const group of map.values()) {
      // Switches first (they head their group of values), then the rest by name.
      group.rows.sort((a, b) => {
        const sa = isSwitchKey(a.key) ? 0 : 1, sb = isSwitchKey(b.key) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return fieldMeta(a.key).label.localeCompare(fieldMeta(b.key).label);
      });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [rows]);

  /** Edits that really differ from what is saved (typing the same value back is not a change). */
  const pending = useMemo(() => {
    const out: { row: PolicyConfigRow; raw: string | boolean }[] = [];
    for (const [key, raw] of Object.entries(edits)) {
      const row = byKey.get(key);
      if (!row) continue;
      const same = typeof raw === "boolean" ? raw === row.value : raw.trim() === asText(row.value).trim();
      if (!same) out.push({ row, raw });
    }
    return out;
  }, [edits, byKey]);

  function setEdit(key: string, raw: string | boolean) {
    setEdits((p) => ({ ...p, [key]: raw }));
    setRowError((p) => (p[key] ? { ...p, [key]: "" } : p));
  }

  function parseRaw(row: PolicyConfigRow, raw: string | boolean): { value?: unknown; error?: string } {
    const kind = valueKind(row.value);
    if (kind === "boolean") return { value: raw === true };
    if (kind === "number") {
      const t = String(raw).trim().replace(/,/g, "");
      if (t === "") return { error: "Type a number." };
      const n = Number(t);
      if (Number.isNaN(n)) return { error: "Must be a number." };
      return { value: n };
    }
    if (kind === "array") {
      const parts = String(raw).split(",").map((s) => s.trim()).filter((s) => s !== "");
      const nums = parts.map(Number);
      if (nums.some((n) => Number.isNaN(n))) return { error: "Use numbers separated by commas." };
      return { value: nums };
    }
    return { value: String(raw).trim() };
  }

  async function saveAll() {
    const changes: { key: string; value: unknown; label: string }[] = [];
    const errs: Record<string, string> = {};
    for (const { row, raw } of pending) {
      const p = parseRaw(row, raw);
      if (p.error) errs[row.key] = p.error;
      else changes.push({ key: row.key, value: p.value, label: fieldMeta(row.key).label });
    }
    setRowError(errs);
    if (Object.keys(errs).length > 0) {
      notify.error("Some values need fixing before saving. They are marked in red.");
      return;
    }
    if (changes.length === 0) return;
    await send(changes);
  }

  const monthName = (m: { month: number; year: number }) => new Date(m.year, m.month - 1, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });

  /** The server says when a date is needed; nothing has been saved at that point. */
  async function send(changes: { key: string; value: unknown; label: string }[], applies?: { effectiveFrom: string; includeConfirmed: boolean }) {
    setSaving(true);
    try {
      const res = await hrmsApi.savePolicyChanges(changes, applies);
      if (!res.ok) {
        if (res.code === "EFFECTIVE_FROM_REQUIRED") { setAsking({ changes }); return; }
        setRowError(res.errors ?? {});
        notify.error(res.message || "No changes to save.");
        return;
      }
      setAsking(null);
      const n = res.saved ?? changes.length;
      const months = res.effects?.months ?? [];
      const skipped = res.effects?.skipped ?? [];
      notify.success(`Saved ${n} change${n === 1 ? "" : "s"}.${months.length ? ` Payslips from ${monthName(months[0])} are being worked out again.` : ""}${skipped.length ? ` ${skipped.map(monthName).join(", ")} left as they are: finance has confirmed ${skipped.length === 1 ? "it" : "them"}.` : ""}`);
      setEdits({});
      setRowError({});
      await load(true);
    } catch (e: any) {
      notify.error(e?.message ?? "Could not save. Nothing yet was changed.");
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    setEdits({});
    setRowError({});
  }

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (pending.length === 0) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [pending.length]);

  return (
    <PageContainer
      title="Policy Configuration"
      stickyActions
      actions={(
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={saving || pending.length === 0} onClick={discard}>Discard</Button>
          <Button write disabled={saving || pending.length === 0} onClick={saveAll}>{saving ? "Saving..." : pending.length > 0 ? `Save changes (${pending.length})` : "Save changes"}</Button>
        </div>
      )}
    >
      <Dialog open={!!asking} onOpenChange={(o) => { if (!o && !saving) setAsking(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>From which date does this apply?</DialogTitle>
            <DialogDescription>
              These settings change pay or attendance. Payslips from the month of this date up to this month are worked out again with the new settings. Earlier months stay as they are.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 px-1">
            <ul className="list-disc space-y-1 pl-5 text-body text-muted-foreground">
              {asking?.changes.map((c) => <li key={c.key}>{c.label}</li>)}
            </ul>
            <div>
              <label htmlFor="applies-from" className="mb-1 block text-caption font-medium text-foreground">Applies from</label>
              <Input id="applies-from" type="date" value={appliesFrom} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setAppliesFrom(e.target.value)} />
              <p className="mt-1 text-caption text-muted-foreground">Attendance rules count from this day. Pay settings (PF, overtime, salary split) count for the whole month.</p>
            </div>
            <label className="flex items-start gap-2 text-body">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={includeConfirmed} onChange={(e) => setIncludeConfirmed(e.target.checked)} />
              <span>Also work out months that finance has already confirmed<span className="block text-caption text-muted-foreground">Only finance can do this. Left unticked, confirmed months do not change.</span></span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setAsking(null)}>Cancel</Button>
            <Button write disabled={saving || !appliesFrom} onClick={() => asking && send(asking.changes, { effectiveFrom: appliesFrom, includeConfirmed })}>{saving ? "Saving..." : "Save and recalculate"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {error && (
        <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3 mb-4">{error}</div>
      )}

      <div className="grid gap-6 @3xl:grid-cols-[230px_1fr] items-start">
        <select aria-label="Section" value={activeSection} onChange={(e) => setActiveSection(e.target.value)} className="h-12 w-full rounded-field border border-border bg-card px-3 text-body font-medium text-foreground md:hidden">
          <option value="holidays">Holiday Calendar</option>
          <option value="dept-emails">Department Emails</option>
          <option value="phone-punch">Phone Punch</option>
          {grouped.map((g) => <option key={g.label} value={slugify(g.label)}>{g.label}</option>)}
        </select>
        <nav className="hidden flex-wrap gap-1 md:flex @3xl:block lg:sticky lg:top-24 @3xl:space-y-0.5">
          <button
            type="button"
            onClick={() => setActiveSection("holidays")}
            className={`flex w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-left text-caption font-medium transition-colors hover:bg-muted hover:text-foreground ${activeSection === "holidays" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
          >
            <CalendarDays className="h-4 w-4 shrink-0" /> Holiday Calendar
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("dept-emails")}
            className={`flex w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-left text-caption font-medium transition-colors hover:bg-muted hover:text-foreground ${activeSection === "dept-emails" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
          >
            <Mail className="h-4 w-4 shrink-0" /> Department Emails
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("phone-punch")}
            className={`flex w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-left text-caption font-medium transition-colors hover:bg-muted hover:text-foreground ${activeSection === "phone-punch" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
          >
            <Fingerprint className="h-4 w-4 shrink-0" /> Phone Punch
          </button>
          {grouped.map(({ label, icon: Icon, rows: catRows }) => {
            const changed = catRows.some((r) => pending.some((p) => p.row.key === r.key));
            return (
              <button
                type="button"
                key={label}
                onClick={() => setActiveSection(slugify(label))}
                className={`flex w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-left text-caption font-medium transition-colors hover:bg-muted hover:text-foreground ${activeSection === slugify(label) ? "bg-muted text-foreground" : "text-muted-foreground"}`}
              >
                <Icon className="h-4 w-4 shrink-0" /> <span className="flex-1">{label}</span>
                {changed && <span className="h-2 w-2 rounded-full bg-primary" aria-label="has unsaved changes" />}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-6">
          {activeSection === "holidays" && (
            <Card id="holidays" className="border-border scroll-mt-6">
              <CardContent className="space-y-5 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-primary/10 text-primary">
                      <CalendarDays className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-section font-bold text-foreground">Holiday Calendar</div>
                      <div className="text-caption text-muted-foreground">{holidays.length} holiday{holidays.length === 1 ? "" : "s"} in {fyText}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 rounded-field border border-border">
                    <button type="button" onClick={() => setHolidayYear((y) => y - 1)} className="rounded-l-field p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Previous year">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="w-24 text-center text-body font-semibold tabular text-foreground">{holidayYear}–{String(holidayYear + 1).slice(2)}</span>
                    <button type="button" onClick={() => setHolidayYear((y) => y + 1)} className="rounded-r-field p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Next year">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-caption">
                  {(["GOVT", "COMPANY", "OPTIONAL"] as HolidayType[]).map((t) => (
                    <Badge key={t} variant={HOLIDAY_TYPE_BADGE[t]}>{holidays.filter((h) => h.type === t).length} {t === "GOVT" ? "Govt" : t === "COMPANY" ? "Company" : "Optional"}</Badge>
                  ))}
                </div>

                <div className="grid gap-3 rounded-card border border-border bg-muted/30 p-4 md:grid-cols-[1fr_11rem_10rem_auto] md:items-end">
                  <div>
                    <label className="mb-1 block text-caption font-semibold text-muted-foreground">Holiday name</label>
                    <Input value={holidayName} onChange={(e) => setHolidayName(e.target.value)} placeholder="For example Gudi Padwa" maxLength={80} />
                  </div>
                  <div>
                    <label className="mb-1 block text-caption font-semibold text-muted-foreground">Date</label>
                    <Input type="date" value={holidayDate} min={`${holidayYear}-04-01`} max={`${holidayYear + 1}-03-31`} onChange={(e) => setHolidayDate(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-caption font-semibold text-muted-foreground">Type</label>
                    <Select value={holidayType} onValueChange={(v) => setHolidayType(v as HolidayType)}>
                      <SelectTrigger className="h-10 w-full md:h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GOVT">Govt holiday</SelectItem>
                        <SelectItem value="OPTIONAL">Optional</SelectItem>
                        <SelectItem value="COMPANY">Company</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button write className="w-full md:w-auto" disabled={addingHoliday} onClick={addHoliday}>{addingHoliday ? "Adding..." : "Add holiday"}</Button>
                  {holidayError && <span className="text-caption text-destructive md:col-span-4">{holidayError}</span>}
                </div>

                {holidaysLoading ? (
                  <div className="py-6 text-center text-body text-muted-foreground">Loading holidays...</div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {[4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3].map((m) => {
                      const y = m >= 4 ? holidayYear : holidayYear + 1;
                      const list = holidays.filter((h) => Number(h.date.slice(5, 7)) === m);
                      return (
                        <div key={m} className="overflow-hidden rounded-card border border-border">
                          <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2">
                            <span className="text-body font-semibold text-foreground">{new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long" })} <span className="font-normal text-muted-foreground">{y}</span></span>
                            <span className="text-caption tabular text-muted-foreground">{list.length || ""}</span>
                          </div>
                          {list.length === 0 ? (
                            <div className="px-3 py-3 text-caption text-muted-foreground/70">No holidays</div>
                          ) : (
                            <ul className="divide-y divide-border">
                              {list.map((h) => (
                                <li key={h.id} className="flex items-center gap-3 px-3 py-2 transition-colors hover:bg-muted/40">
                                  <span className="w-7 shrink-0 text-center text-body font-semibold tabular text-foreground">{h.date.slice(8, 10)}</span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-body text-foreground">{h.name}</span>
                                    <Badge variant={HOLIDAY_TYPE_BADGE[h.type]} className="mt-0.5">{h.type}</Badge>
                                  </span>
                                  <WriteButton onClick={() => removeHoliday(h)} className="shrink-0 rounded-field p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive" aria-label={`Remove ${h.name}`}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </WriteButton>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {activeSection === "dept-emails" && <DepartmentEmailsCard />}
          {activeSection === "phone-punch" && <PhonePunchAdminHrms part="settings" />}

          {loading && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}
          {!loading && grouped.filter((g) => slugify(g.label) === activeSection).map(({ label, icon: Icon, rows: catRows }) => (
            <Card key={label} id={slugify(label)} className="border-border scroll-mt-6">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2.5 mb-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-field bg-muted text-muted-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-section font-bold text-foreground">{label}</div>
                </div>
                <SettingsTable
                  rows={catRows}
                  current={current}
                  switchOn={switchOn}
                  pendingKeys={new Set(pending.map((p) => p.row.key))}
                  rowError={rowError}
                  setEdit={setEdit}
                  people={people}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

/** The first sentence only, kept to one line; the full text stays in the tooltip. */
const oneLine = (d: string) => {
  const first = d.split(/(?<=[.!?])\s/)[0];
  return first.length > 72 ? `${first.slice(0, first.lastIndexOf(" ", 69))}…` : first;
};

interface SettingsTableProps {
  rows: PolicyConfigRow[];
  current: (row: PolicyConfigRow) => unknown;
  switchOn: (key: string) => boolean;
  pendingKeys: Set<string>;
  rowError: Record<string, string>;
  setEdit: (key: string, raw: string | boolean) => void;
  people: { empNo: string; name: string }[];
}

/** Headless table: the setting and its one-line note on the left, the control in a fixed column on the right. */
function SettingsTable({ rows, current, switchOn, pendingKeys, rowError, setEdit, people }: SettingsTableProps) {
  const columns = useMemo<ColumnDef<PolicyConfigRow>[]>(() => [
    {
      id: "setting",
      header: "Setting",
      cell: ({ row: { original: row } }) => {
        const meta = fieldMeta(row.key);
        const controller = CONTROLLED_BY[row.key];
        const locked = controller ? !switchOn(controller) : false;
        return (
          <div className={`min-w-0 ${controller ? "pl-4" : ""}`}>
            <div className={`truncate text-body text-foreground ${isSwitchKey(row.key) ? "font-semibold" : "font-medium"}`}>
              {meta.label} {pendingKeys.has(row.key) && <span className="text-caption font-normal text-primary">(changed)</span>}
            </div>
            {meta.description && <div className="truncate text-caption text-muted-foreground" title={meta.description}>{locked ? "Switch on the setting above to edit this." : oneLine(meta.description)}</div>}
            {rowError[row.key] && <div className="text-caption text-destructive">{rowError[row.key]}</div>}
          </div>
        );
      },
    },
    {
      id: "value",
      header: "Value",
      cell: ({ row: { original: row } }) => {
        const meta = fieldMeta(row.key);
        const kind = valueKind(row.value);
        const val = current(row);
        const controller = CONTROLLED_BY[row.key];
        const locked = controller ? !switchOn(controller) : false;
        if (meta.readOnly) {
          return <Badge variant="outline" className="text-muted-foreground">{meta.options?.find((o) => o.value === row.value)?.label ?? String(row.value)}</Badge>;
        }
        if (kind === "boolean") return <Switch checked={val === true} disabled={locked} onCheckedChange={(checked) => setEdit(row.key, checked)} aria-label={meta.label} />;
        if (row.key === "access.configurer_empno") {
          return (
            <Select value={String(val)} disabled={!(getCurrentUser() as { superAdmin?: boolean } | null)?.superAdmin} onValueChange={(v) => setEdit(row.key, v)}>
              <SelectTrigger className="h-9 w-full text-body"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(people.some((p) => p.empNo === String(val)) ? people : [{ empNo: String(val), name: String(val) }, ...people]).map((p) => <SelectItem key={p.empNo} value={p.empNo}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          );
        }
        if (meta.options) {
          return (
            <Select value={String(val)} disabled={locked} onValueChange={(v) => setEdit(row.key, v)}>
              <SelectTrigger className="h-9 w-full text-body"><SelectValue /></SelectTrigger>
              <SelectContent>{meta.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          );
        }
        return (
          <div className="flex items-center gap-2">
            <Input
              className={`h-9 w-28 text-body ${rowError[row.key] ? "border-destructive" : ""}`}
              value={asText(val)}
              disabled={locked}
              inputMode={kind === "number" ? "decimal" : undefined}
              onChange={(e) => setEdit(row.key, e.target.value)}
            />
            {meta.unit && <span className="truncate text-caption text-muted-foreground">{meta.unit}</span>}
          </div>
        );
      },
    },
  ], [current, switchOn, pendingKeys, rowError, setEdit, people]);

  const table = useReactTable({ autoResetAll: false, data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => r.key });
  return (
    <Table className="w-full table-fixed border-collapse">
      <colgroup><col /><col className="w-[17rem] max-md:w-[11.5rem]" /></colgroup>
      <TableHeader>
        <TableRow>
          {table.getHeaderGroups()[0].headers.map((h) => (
            <TableHead key={h.id} className="border-b border-border pb-2 text-left text-caption font-semibold uppercase tracking-wide text-muted-foreground">{flexRender(h.column.columnDef.header, h.getContext())}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((r) => (
          <TableRow key={r.id} className={`border-b border-border last:border-0 ${isSwitchKey(r.original.key) ? "bg-muted/40" : ""} ${CONTROLLED_BY[r.original.key] && !switchOn(CONTROLLED_BY[r.original.key]) ? "opacity-50" : ""}`}>
            {r.getVisibleCells().map((c) => (
              <TableCell key={c.id} className="py-3 pr-4 align-middle last:pr-0">{renderCell(c.column.columnDef.cell, c.getContext())}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
