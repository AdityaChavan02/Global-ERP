import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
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
};

function categoryOf(key: string): string {
  const prefix = key.split(".")[0];
  return CATEGORY_LABELS[prefix] ?? prefix;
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
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});

  // F10: holiday calendar
  const holidayYear = new Date().getFullYear();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidaysLoading, setHolidaysLoading] = useState(true);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayType, setHolidayType] = useState<HolidayType>("GOVT");
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);

  async function loadHolidays() {
    setHolidaysLoading(true);
    try {
      const res = await hrmsApi.listHolidays(holidayYear);
      setHolidays((res.data ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)));
    } catch (e) {
      console.error("Failed to load holidays", e);
    } finally {
      setHolidaysLoading(false);
    }
  }

  useEffect(() => {
    loadHolidays();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      await loadHolidays();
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
      await loadHolidays();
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
    const map = new Map<string, PolicyConfigRow[]>();
    for (const row of rows) {
      const cat = categoryOf(row.key);
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(row);
    }
    for (const list of map.values()) list.sort((a, b) => fieldMeta(a.key).label.localeCompare(fieldMeta(b.key).label));
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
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

      <Card className="border-border mb-6">
        <CardContent className="pt-6 space-y-4">
          <div>
            <div className="text-section font-bold text-foreground">Holiday Calendar - {holidayYear}</div>
            <p className="text-caption text-muted-foreground mt-1">
              One edit here updates every employee's leave-container calendar and the events feed.
            </p>
          </div>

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

      {loading && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}
      {!loading && (
        <div className="space-y-6">
          {grouped.map(([category, catRows]) => (
            <Card key={category} className="border-border">
              <CardContent className="pt-6">
                <div className="text-overline text-muted-foreground mb-4">{category}</div>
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
      )}
    </PageContainer>
  );
}
