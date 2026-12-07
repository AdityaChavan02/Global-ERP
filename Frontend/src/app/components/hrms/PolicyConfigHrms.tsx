import { WriteButton } from "../ui/view-only";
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
import { Badge } from "../ui/badge";
import { notify } from "../ui/notify";
import { hrmsApi, PolicyConfigRow, Holiday, HolidayType } from "../../services/hrmsApi";
import { fieldMeta, CONTROLLED_BY, isSwitchKey } from "../../config/policyFieldMeta";
import DepartmentEmailsCard from "./DepartmentEmailsCard";
import PhonePunchAdminHrms from "./PhonePunchAdminHrms";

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
  access: "Access and sign-in",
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

  // Holiday calendar: HR adds every holiday themselves.
  const [holidayYear, setHolidayYear] = useState(new Date().getFullYear());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidaysLoading, setHolidaysLoading] = useState(true);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayType, setHolidayType] = useState<HolidayType>("GOVT");
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);

  async function loadHolidays(year: number) {
    setHolidaysLoading(true);
    try {
      const res = await hrmsApi.listHolidays(year);
      setHolidays((res.data ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)));
    } catch (e) {
      console.error("Failed to load holidays", e);
    } finally {
      setHolidaysLoading(false);
    }
  }
  useEffect(() => { loadHolidays(holidayYear); }, [holidayYear]);

  async function addHoliday() {
    const name = holidayName.trim().replace(/\s+/g, " ");
    if (!name || !holidayDate) { setHolidayError("Type the holiday name and pick a date."); return; }
    if (new Date(holidayDate).getFullYear() !== holidayYear) {
      setHolidayError(`That date is not in ${holidayYear}. Change the year above, or pick a date in ${holidayYear}.`);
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
      setHolidayError(e instanceof Error ? e.message : "Failed to add holiday.");
    } finally {
      setAddingHoliday(false);
    }
  }

  async function removeHoliday(h: Holiday) {
    if (!window.confirm(`Remove "${h.name}"? Attendance and payroll for that day will treat it as a working day.`)) return;
    setHolidays((prev) => prev.filter((x) => x.id !== h.id));
    try {
      await hrmsApi.deleteHoliday(h.id);
    } catch (e) {
      console.error("Failed to delete holiday", e);
      await loadHolidays(holidayYear);
    }
  }

  async function load(silent = false) {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await hrmsApi.listPolicyConfig();
      setRows(res.data ?? []);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load policy configuration.");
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
    setSaving(true);
    try {
      const res = await hrmsApi.savePolicyChanges(changes);
      if (!res.ok) {
        setRowError(res.errors ?? {});
        notify.error(res.message || "Nothing was saved.");
        return;
      }
      notify.success(`Saved ${res.saved ?? changes.length} change${(res.saved ?? changes.length) === 1 ? "" : "s"}.`);
      setEdits({});
      setRowError({});
      await load(true);
    } catch (e: any) {
      notify.error(e?.message ?? "Could not save. Nothing was changed.");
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
    <PageContainer title="Policy Configuration">
      <div className="sticky top-0 z-20 mb-4 grid grid-cols-2 gap-2 bg-background/95 py-2 backdrop-blur md:flex md:justify-start">
        <Button write disabled={saving || pending.length === 0} onClick={saveAll}>{saving ? "Saving..." : pending.length > 0 ? `Save changes (${pending.length})` : "Save changes"}</Button>
        <Button variant="outline" disabled={saving || pending.length === 0} onClick={discard}>Discard</Button>
      </div>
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
              <CardContent className="pt-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-primary/10 text-primary">
                      <CalendarDays className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-section font-bold text-foreground">Holiday Calendar</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 rounded-field border border-border">
                    <button type="button" onClick={() => setHolidayYear((y) => y - 1)} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-l-field transition-colors" aria-label="Previous year">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="w-14 text-center text-body font-semibold tabular text-foreground">{holidayYear}</span>
                    <button type="button" onClick={() => setHolidayYear((y) => y + 1)} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-r-field transition-colors" aria-label="Next year">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-card border border-border bg-card p-4 md:flex-row md:flex-wrap md:items-end">
                  <div className="md:min-w-[14rem] md:flex-1">
                    <label className="block text-caption font-bold text-muted-foreground mb-1">Holiday name</label>
                    <Input value={holidayName} onChange={(e) => setHolidayName(e.target.value)} placeholder="For example Gudi Padwa" maxLength={80} />
                  </div>
                  <div>
                    <label className="block text-caption font-bold text-muted-foreground mb-1">Date</label>
                    <Input type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} className="w-40" />
                  </div>
                  <div>
                    <label className="block text-caption font-bold text-muted-foreground mb-1">Type</label>
                    <Select value={holidayType} onValueChange={(v) => setHolidayType(v as HolidayType)}>
                      <SelectTrigger className="h-10 w-full md:h-9 md:w-36"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GOVT">Govt holiday</SelectItem>
                        <SelectItem value="OPTIONAL">Optional</SelectItem>
                        <SelectItem value="COMPANY">Company</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button write className="w-full md:w-auto" disabled={addingHoliday} onClick={addHoliday}>{addingHoliday ? "Adding..." : "Add holiday"}</Button>
                  {holidayError && <span className="basis-full text-caption text-destructive">{holidayError}</span>}
                </div>

                {holidaysLoading ? (
                  <div className="text-body text-muted-foreground py-6 text-center">Loading holidays...</div>
                ) : holidays.length === 0 ? (
                  <div className="text-body text-muted-foreground py-6 text-center">No holidays added for {holidayYear} yet.</div>
                ) : (
                  <div className="divide-y divide-border border border-border rounded-card overflow-hidden">
                    {holidays.map((h) => (
                      <div key={h.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/40 transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-caption font-mono text-muted-foreground whitespace-nowrap">
                            {new Date(h.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                          </span>
                          <span className="text-body font-medium text-foreground truncate">{h.name}</span>
                          <Badge variant={HOLIDAY_TYPE_BADGE[h.type]}>{h.type}</Badge>
                        </div>
                        <WriteButton onClick={() => removeHoliday(h)} className="shrink-0 p-1.5 rounded-field text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors" aria-label={`Remove ${h.name}`}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </WriteButton>
                      </div>
                    ))}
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
                <div className="space-y-1">
                  {catRows.map((row) => {
                    const meta = fieldMeta(row.key);
                    const kind = valueKind(row.value);
                    const val = current(row);
                    const controller = CONTROLLED_BY[row.key];
                    const locked = controller ? !switchOn(controller) : false;
                    const isHead = isSwitchKey(row.key);
                    const dirty = pending.some((p) => p.row.key === row.key);
                    return (
                      <div
                        key={row.key}
                        className={`flex flex-col gap-2 py-3.5 border-b border-border last:border-0 md:flex-row md:items-start md:justify-between md:gap-4 ${isHead ? "mt-2 bg-muted/40 -mx-2 px-2 rounded-field" : ""} ${locked ? "opacity-50" : ""}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className={`text-body text-foreground ${isHead ? "font-semibold" : "font-medium"} ${controller ? "pl-3" : ""}`}>
                            {meta.label} {dirty && <span className="text-caption text-primary font-normal">(changed)</span>}
                          </div>
                          {meta.description && <div className={`text-caption text-muted-foreground mt-0.5 ${controller ? "pl-3" : ""}`}>{meta.description}</div>}
                          {locked && <div className="text-caption text-muted-foreground mt-1 pl-3">Switch on the setting above to edit this.</div>}
                          {rowError[row.key] && <div className="text-caption text-destructive mt-1">{rowError[row.key]}</div>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {meta.readOnly ? (
                            <Badge variant="outline" className="text-muted-foreground">
                              {meta.options?.find((o) => o.value === row.value)?.label ?? String(row.value)}
                            </Badge>
                          ) : kind === "boolean" ? (
                            <Switch checked={val === true} disabled={locked} onCheckedChange={(checked) => setEdit(row.key, checked)} aria-label={meta.label} />
                          ) : meta.options ? (
                            <Select value={String(val)} disabled={locked} onValueChange={(v) => setEdit(row.key, v)}>
                              <SelectTrigger className="h-10 w-full text-body md:h-8 md:w-56"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {meta.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          ) : (
                            <>
                              <Input
                                className={`w-36 h-8 text-body ${rowError[row.key] ? "border-destructive" : ""}`}
                                value={asText(val)}
                                disabled={locked}
                                inputMode={kind === "number" ? "decimal" : undefined}
                                onChange={(e) => setEdit(row.key, e.target.value)}
                              />
                              {meta.unit && <span className="text-caption text-muted-foreground whitespace-nowrap">{meta.unit}</span>}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
