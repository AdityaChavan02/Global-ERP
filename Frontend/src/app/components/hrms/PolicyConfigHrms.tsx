import { useEffect, useMemo, useState } from "react";
import {
  Trash2, ChevronLeft, ChevronRight, Sparkles, CalendarDays, Clock3, Landmark,
  Wallet, DoorOpen, BellRing, AlertTriangle, SlidersHorizontal, type LucideIcon,
} from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Combobox } from "../ui/combobox";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { hrmsApi, PolicyConfigRow, Holiday, HolidayType } from "../../services/hrmsApi";
import { fieldMeta } from "../../config/policyFieldMeta";
import { INDIAN_HOLIDAY_SUGGESTIONS, suggestedDateForYear } from "../../config/indianHolidaySuggestions";

const HOLIDAY_TYPE_BADGE: Record<HolidayType, "default" | "secondary" | "success"> = {
  GOVT: "default",
  OPTIONAL: "secondary",
  COMPANY: "success",
};

const CATEGORY_LABELS: Record<string, string> = {
  leave: "Leave",
  attendance: "Attendance",
  statutory: "Statutory",
  ctc: "CTC Calculation",
  notice_period: "Notice Period",
  notification: "Reminder Timing",
  grievance: "Issue Resolution",
  payroll: "Payroll",
  bonus: "Diwali Bonus",
  holiday: "Diwali Holiday",
};

const CATEGORY_ICON: Record<string, LucideIcon> = {
  leave: CalendarDays,
  attendance: Clock3,
  statutory: Landmark,
  ctc: Wallet,
  notice_period: DoorOpen,
  notification: BellRing,
  grievance: AlertTriangle,
};

function categoryPrefixOf(key: string): string {
  return key.split(".")[0];
}

function slugify(label: string): string {
  return `cat-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

type EditableValue = string | number | boolean | unknown[];

function valueKind(value: unknown): "boolean" | "number" | "array" | "string" {
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return "number";
  if (Array.isArray(value)) return "array";
  return "string";
}

export default function PolicyConfigHrms() {
  const [rows, setRows] = useState<PolicyConfigRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<string>("holidays");
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});

  // F10: holiday calendar
  const [holidayYear, setHolidayYear] = useState(new Date().getFullYear());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidaysLoading, setHolidaysLoading] = useState(true);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayType, setHolidayType] = useState<HolidayType>("GOVT");
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);
  const [bulkAdding, setBulkAdding] = useState(false);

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

  useEffect(() => {
    loadHolidays(holidayYear);
  }, [holidayYear]);

  // The handful of nationally-fixed holidays (same date every year) not yet
  // on this year's calendar - one click each, or all of them at once, skips
  // typing out the whole govt calendar by hand every January.
  const missingFixedHolidays = useMemo(() => {
    const existingDates = new Set(holidays.map((h) => h.date));
    return INDIAN_HOLIDAY_SUGGESTIONS
      .filter((s) => s.fixedMonthDay)
      .map((s) => ({ suggestion: s, date: suggestedDateForYear(s, holidayYear)! }))
      .filter(({ date }) => !existingDates.has(date));
  }, [holidays, holidayYear]);

  async function quickAddHoliday(name: string, date: string, type: HolidayType) {
    setHolidayError(null);
    try {
      await hrmsApi.createHoliday({ date, name, type });
      await loadHolidays(holidayYear);
    } catch (e) {
      setHolidayError(e instanceof Error ? e.message : `Failed to add ${name}.`);
    }
  }

  async function addAllFixedHolidays() {
    if (missingFixedHolidays.length === 0) return;
    setBulkAdding(true);
    setHolidayError(null);
    try {
      for (const { suggestion, date } of missingFixedHolidays) {
        await hrmsApi.createHoliday({ date, name: suggestion.name, type: suggestion.type });
      }
      await loadHolidays(holidayYear);
    } catch (e) {
      setHolidayError(e instanceof Error ? e.message : "Failed to add the national holidays.");
    } finally {
      setBulkAdding(false);
    }
  }

  function pickHolidaySuggestion(name: string) {
    setHolidayName(name);
    const suggestion = INDIAN_HOLIDAY_SUGGESTIONS.find((s) => s.name === name);
    if (suggestion) {
      setHolidayType(suggestion.type);
      const suggestedDate = suggestedDateForYear(suggestion, holidayYear);
      if (suggestedDate) setHolidayDate(suggestedDate);
    }
  }

  async function addHoliday() {
    if (!holidayName.trim() || !holidayDate) {
      setHolidayError("Name and date are required.");
      return;
    }
    setAddingHoliday(true);
    setHolidayError(null);
    try {
      await hrmsApi.createHoliday({ date: holidayDate, name: holidayName.trim(), type: holidayType });
      setHolidayName("");
      setHolidayDate("");
      setHolidayType("GOVT");
      await loadHolidays(holidayYear);
    } catch (e) {
      setHolidayError(e instanceof Error ? e.message : "Failed to add holiday.");
    } finally {
      setAddingHoliday(false);
    }
  }

  async function removeHoliday(id: string) {
    setHolidays((prev) => prev.filter((h) => h.id !== id));
    try {
      await hrmsApi.deleteHoliday(id);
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

  useEffect(() => {
    load();
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; icon: LucideIcon; rows: PolicyConfigRow[] }>();
    for (const row of rows) {
      if (row.key === "holiday.auto_seeded_years") continue; // internal bookkeeping, not a setting
      const prefix = categoryPrefixOf(row.key);
      const label = CATEGORY_LABELS[prefix] ?? prefix;
      if (!map.has(prefix)) map.set(prefix, { label, icon: CATEGORY_ICON[prefix] ?? SlidersHorizontal, rows: [] });
      map.get(prefix)!.rows.push(row);
    }
    for (const group of map.values()) group.rows.sort((a, b) => fieldMeta(a.key).label.localeCompare(fieldMeta(b.key).label));
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [rows]);

  function draftFor(row: PolicyConfigRow): string {
    if (row.key in drafts) return drafts[row.key];
    return Array.isArray(row.value) ? row.value.join(", ") : String(row.value);
  }

  async function saveValue(row: PolicyConfigRow, raw: string) {
    const kind = valueKind(row.value);
    let parsed: EditableValue;
    if (kind === "number") {
      const n = Number(raw);
      if (Number.isNaN(n)) {
        setRowError((p) => ({ ...p, [row.key]: "Must be a number." }));
        return;
      }
      parsed = n;
    } else if (kind === "array") {
      parsed = raw.split(",").map((s) => {
        const trimmed = s.trim();
        const n = Number(trimmed);
        return trimmed !== "" && !Number.isNaN(n) ? n : trimmed;
      }).filter((s) => s !== "");
    } else {
      parsed = raw;
    }

    setSavingKey(row.key);
    setRowError((p) => ({ ...p, [row.key]: "" }));
    try {
      await hrmsApi.updatePolicyConfig(row.key, parsed);
      setSavedKey(row.key);
      setTimeout(() => setSavedKey((k) => (k === row.key ? null : k)), 2000);
      await load(true);
      setDrafts((p) => {
        const next = { ...p };
        delete next[row.key];
        return next;
      });
    } catch (e: any) {
      setRowError((p) => ({ ...p, [row.key]: e?.message ?? "Failed to save." }));
    } finally {
      setSavingKey(null);
    }
  }

  async function saveBoolean(row: PolicyConfigRow, next: boolean) {
    setSavingKey(row.key);
    setRowError((p) => ({ ...p, [row.key]: "" }));
    try {
      await hrmsApi.updatePolicyConfig(row.key, next);
      setSavedKey(row.key);
      setTimeout(() => setSavedKey((k) => (k === row.key ? null : k)), 2000);
      await load(true);
    } catch (e: any) {
      setRowError((p) => ({ ...p, [row.key]: e?.message ?? "Failed to save." }));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <PageContainer title="Policy Configuration">
      <p className="text-body text-muted-foreground mb-6 max-w-2xl">
        These settings control how leave, attendance, and payroll rules work across the company. Changes take effect immediately.
      </p>
      {error && (
        <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3 mb-4">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[220px_1fr] items-start">
        {/* Settings nav - jumps to a section; sticky so it stays in view while reading a long list of rules. */}
        <nav className="flex flex-wrap gap-1 lg:block lg:sticky lg:top-6 lg:space-y-0.5">
          <button
            type="button"
            onClick={() => setActiveSection("holidays")}
            className={`flex w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-left text-caption font-medium transition-colors hover:bg-muted hover:text-foreground ${activeSection === "holidays" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
          >
            <CalendarDays className="h-4 w-4 shrink-0" /> Holiday Calendar
          </button>
          {grouped.map(({ label, icon: Icon }) => (
            <button
              type="button"
              key={label}
              onClick={() => setActiveSection(slugify(label))}
              className={`flex w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-left text-caption font-medium transition-colors hover:bg-muted hover:text-foreground ${activeSection === slugify(label) ? "bg-muted text-foreground" : "text-muted-foreground"}`}
            >
              <Icon className="h-4 w-4 shrink-0" /> {label}
            </button>
          ))}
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
                    <p className="text-caption text-muted-foreground mt-0.5">
                      Updates every employee's leave calendar and the events feed.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-field border border-border">
                  <button
                    type="button"
                    onClick={() => setHolidayYear((y) => y - 1)}
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-l-field transition-colors"
                    aria-label="Previous year"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="w-14 text-center text-body font-semibold tabular text-foreground">{holidayYear}</span>
                  <button
                    type="button"
                    onClick={() => setHolidayYear((y) => y + 1)}
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-r-field transition-colors"
                    aria-label="Next year"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {missingFixedHolidays.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-card border border-dashed border-primary/30 bg-primary/5 p-3">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="text-caption text-muted-foreground">
                    {missingFixedHolidays.length} fixed national holiday{missingFixedHolidays.length === 1 ? "" : "s"} not on the {holidayYear} calendar yet:
                  </span>
                  {missingFixedHolidays.map(({ suggestion, date }) => (
                    <button
                      key={suggestion.name}
                      type="button"
                      onClick={() => quickAddHoliday(suggestion.name, date, suggestion.type)}
                      className="rounded-field border border-primary/30 bg-card px-2 py-1 text-caption font-medium text-primary transition-colors hover:bg-primary/10"
                    >
                      + {suggestion.name}
                    </button>
                  ))}
                  <Button size="xs" variant="secondary" disabled={bulkAdding} onClick={addAllFixedHolidays} className="ml-auto">
                    {bulkAdding ? "Adding..." : "Add all"}
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-3 bg-muted rounded-card p-4 border border-border">
                <div className="min-w-[14rem]">
                  <label className="block text-caption font-bold text-muted-foreground mb-1">Festival / holiday name</label>
                  <Combobox
                    value={holidayName}
                    onChange={pickHolidaySuggestion}
                    options={INDIAN_HOLIDAY_SUGGESTIONS.map((s) => ({ value: s.name, hint: s.type }))}
                    placeholder="Select or type a name..."
                    searchPlaceholder="Search Indian festivals..."
                    allowCreate
                  />
                </div>
                <div>
                  <label className="block text-caption font-bold text-muted-foreground mb-1">Date</label>
                  <Input
                    type="date"
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    className="w-40"
                  />
                </div>
                <div>
                  <label className="block text-caption font-bold text-muted-foreground mb-1">Type</label>
                  <Select value={holidayType} onValueChange={(v) => setHolidayType(v as HolidayType)}>
                    <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="GOVT">Govt holiday</SelectItem>
                      <SelectItem value="OPTIONAL">Optional</SelectItem>
                      <SelectItem value="COMPANY">Company</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button disabled={addingHoliday} onClick={addHoliday}>
                  {addingHoliday ? "Adding..." : "Add holiday"}
                </Button>
                {holidayError && <span className="text-caption text-destructive">{holidayError}</span>}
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
                      <button
                        onClick={() => removeHoliday(h.id)}
                        className="shrink-0 p-1.5 rounded-field text-muted-foreground hover:text-crit hover:bg-crit-soft transition-colors"
                        aria-label={`Remove ${h.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="text-caption text-muted-foreground border-t border-border pt-3">
                Payroll working days (F1): computed automatically as the real calendar-day count for the
                current month (28-31) - not a setting, nothing to configure here.
              </div>
            </CardContent>
          </Card>
          )}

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
                <div className="space-y-4">
                  {catRows.map((row) => {
                    const meta = fieldMeta(row.key);
                    const kind = valueKind(row.value);
                    const isSaving = savingKey === row.key;
                    return (
                      <div key={row.key} className="flex items-start justify-between gap-4 py-2 border-b border-border last:border-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-body font-medium text-foreground">{meta.label}</div>
                          {meta.description && <div className="text-caption text-muted-foreground mt-0.5">{meta.description}</div>}
                          {rowError[row.key] && <div className="text-caption text-destructive mt-1">{rowError[row.key]}</div>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {meta.readOnly ? (
                            <Badge variant="outline" className="text-muted-foreground">
                              {meta.options?.find((o) => o.value === row.value)?.label ?? String(row.value)}
                            </Badge>
                          ) : kind === "boolean" ? (
                            <Switch
                              checked={row.value as boolean}
                              disabled={isSaving}
                              onCheckedChange={(checked) => saveBoolean(row, checked)}
                            />
                          ) : meta.options ? (
                            <Select
                              value={String(row.value)}
                              disabled={isSaving}
                              onValueChange={(v) => saveValue(row, v)}
                            >
                              <SelectTrigger className="w-56 h-8 text-body">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {meta.options.map((o) => (
                                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <>
                              <Input
                                className="w-36 h-8 text-body"
                                value={draftFor(row)}
                                disabled={isSaving}
                                onChange={(e) => setDrafts((p) => ({ ...p, [row.key]: e.target.value }))}
                              />
                              {meta.unit && <span className="text-caption text-muted-foreground whitespace-nowrap">{meta.unit}</span>}
                              <Button size="sm" disabled={isSaving} onClick={() => saveValue(row, draftFor(row))}>
                                {isSaving ? "..." : "Save"}
                              </Button>
                            </>
                          )}
                          {savedKey === row.key && (
                            <Badge variant="outline" className="text-good border-good/20 bg-good-soft/60 dark:bg-good-soft/40">
                              Saved
                            </Badge>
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
