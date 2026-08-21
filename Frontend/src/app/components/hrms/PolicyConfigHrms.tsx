import { useEffect, useMemo, useState } from "react";
import HrmsShell from "./HrmsShell";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { hrmsApi, PolicyConfigRow } from "../../services/hrmsApi";

const CATEGORY_LABELS: Record<string, string> = {
  leave: "Leave",
  attendance: "Attendance",
  statutory: "Statutory",
  ctc: "CTC Calculation",
  notice_period: "Notice Period",
  notification: "Notification Lead Times",
  grievance: "Grievance",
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

  async function load() {
    setLoading(true);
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
    for (const list of map.values()) list.sort((a, b) => a.key.localeCompare(b.key));
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);

  function draftFor(row: PolicyConfigRow): string {
    if (row.key in drafts) return drafts[row.key];
    return Array.isArray(row.value) ? row.value.join(", ") : String(row.value);
  }

  async function saveText(row: PolicyConfigRow) {
    const kind = valueKind(row.value);
    const raw = draftFor(row);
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
      await load();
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
      await load();
    } catch (e: any) {
      setRowError((p) => ({ ...p, [row.key]: e?.message ?? "Failed to save." }));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <HrmsShell title="Policy Configuration">
      {error && (
        <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mb-4">{error}</div>
      )}
      {loading && <div className="text-sm text-muted-foreground py-8 text-center">Loading…</div>}
      {!loading && (
        <div className="space-y-6">
          {grouped.map(([category, catRows]) => (
            <Card key={category} className="border-border">
              <CardContent className="pt-6">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">{category}</div>
                <div className="space-y-3">
                  {catRows.map((row) => {
                    const kind = valueKind(row.value);
                    const isSaving = savingKey === row.key;
                    return (
                      <div key={row.key} className="flex items-start justify-between gap-4 py-2 border-b border-border last:border-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-mono text-foreground">{row.key}</div>
                          {row.description && <div className="text-xs text-muted-foreground mt-0.5">{row.description}</div>}
                          {rowError[row.key] && <div className="text-xs text-destructive mt-1">{rowError[row.key]}</div>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {kind === "boolean" ? (
                            <Switch
                              checked={row.value as boolean}
                              disabled={isSaving}
                              onCheckedChange={(checked) => saveBoolean(row, checked)}
                            />
                          ) : (
                            <>
                              <Input
                                className="w-40 h-8 text-sm"
                                value={draftFor(row)}
                                disabled={isSaving}
                                onChange={(e) => setDrafts((p) => ({ ...p, [row.key]: e.target.value }))}
                              />
                              <Button size="sm" disabled={isSaving} onClick={() => saveText(row)}>
                                {isSaving ? "…" : "Save"}
                              </Button>
                            </>
                          )}
                          {savedKey === row.key && (
                            <Badge variant="outline" className="text-green-700 dark:text-green-400 border-green-200 dark:border-green-900 bg-green-100/60 dark:bg-green-950/40">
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
    </HrmsShell>
  );
}
