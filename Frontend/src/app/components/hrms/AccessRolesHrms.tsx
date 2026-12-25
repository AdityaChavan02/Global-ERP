import { useCallback, useEffect, useMemo, useState } from "react";
import SeniorLogins from "./SeniorLogins";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Check, ChevronDown, ChevronRight, Search } from "lucide-react";
import { GridTable } from "../ui/grid-table";
import { ResizableDrawer } from "../ui/resizable-drawer";
import type { ColumnDef } from "@tanstack/react-table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import PasswordCodeButton from "./PasswordCodeButton";
import { getCurrentUser, canEditArea } from "../../utils/auth";
import { resetPin, signInNumbers, type SignInNumber } from "../../services/pinApi";
import { askConfirm } from "../ui/confirm-dialog";
import {
  hrmsApi, AccessModule, AccessGrant, AccessOwnMap, AccessRegistry, AccessTemplates, AccessUserRow, AccessUserDetail, AccessAuditRow,
} from "../../services/hrmsApi";

/**
 * Access & Roles. Every feature is a module. For each module a person (or a role, or a department) can have no access,
 * view access, or edit access; edit can be for everyone or only for the people below the person in the reporting line.
 * A person's own settings replace the role and department settings, module by module.
 */

type Choice = "none" | "view" | "edit-below" | "edit-all";
const CHOICES: { key: Choice; label: string; hint: string }[] = [
  { key: "none", label: "No access", hint: "Does not see this at all." },
  { key: "view", label: "View", hint: "Can look, can't yet change anything." },
  { key: "edit-below", label: "Edit team", hint: "Can change only the people who report to them." },
  { key: "edit-all", label: "Edit all", hint: "Can change anyone." },
];
const SAYS: Record<Choice, string> = { none: "no access", view: "view only", "edit-below": "edit their team", "edit-all": "edit everyone" };

const toChoice = (v: AccessGrant | "none" | undefined): Choice =>
  v === undefined || v === "none" ? "none" : v.level === "view" ? "view" : v.scope === "BELOW" ? "edit-below" : "edit-all";
const fromChoice = (c: Choice): AccessGrant | "none" =>
  c === "none" ? "none" : c === "view" ? { level: "view", scope: "ALL" } : { level: "edit", scope: c === "edit-below" ? "BELOW" : "ALL" };

/** One module's choice: a small menu showing what is chosen now. */
function ChoicePick({ value, onPick, disabled, faded }: { value: Choice; onPick: (c: Choice) => void; disabled: boolean; faded: boolean }) {
  return (
    <Select value={value} disabled={disabled} onValueChange={(v) => onPick(v as Choice)}>
      <SelectTrigger className={`h-9 w-full text-label @lg:w-[150px] ${value === "none" ? "text-muted-foreground" : ""} ${faded ? "opacity-70" : ""}`} aria-label="Access level"><SelectValue /></SelectTrigger>
      <SelectContent>{CHOICES.map((c) => <SelectItem key={c.key} value={c.key} title={c.hint}>{c.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

interface GridProps {
  registry: AccessRegistry;
  value: AccessOwnMap;
  onChange: (next: AccessOwnMap) => void;
  /** A person can follow their role (nothing set by hand); a template cannot. */
  allowInherit: boolean;
  disabled: boolean;
  /** Person view: what they actually get now, and where it comes from. */
  effective?: AccessUserDetail["effective"];
}

function GrantGrid({ registry, value, onChange, allowInherit, disabled, effective }: GridProps) {
  const [q, setQ] = useState("");
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const needle = q.trim().toLowerCase();

  const chosen = (k: string): { c: Choice; custom: boolean; from?: string } => {
    if (value[k] !== undefined) return { c: toChoice(value[k]), custom: allowInherit };
    if (allowInherit) { const e = effective?.[k]; return { c: toChoice(e), custom: false, from: e?.source }; }
    return { c: "none", custom: false };
  };
  const setOne = (keys: string[], c: Choice) => { const next = { ...value }; for (const k of keys) next[k] = fromChoice(c); onChange(next); };
  const reset = (keys: string[]) => { const next = { ...value }; for (const k of keys) delete next[k]; onChange(next); };

  const groups = registry.groups.map((g) => ({
    name: g,
    modules: registry.modules.filter((m) => m.group === g && (!needle || `${m.label} ${m.description}`.toLowerCase().includes(needle)) && (!onlyCustom || value[m.key] !== undefined)),
  })).filter((g) => g.modules.length);
  const customCount = Object.keys(value).length;
  const isOpen = (name: string, mods: AccessModule[]) => open.has(name) || !!needle || onlyCustom || (allowInherit && mods.some((m) => value[m.key] !== undefined));
  const flip = (name: string, now: boolean) => setOpen((s) => { const n = new Set(s); if (now) n.delete(name); else n.add(name); return n; });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a feature, e.g. attendance" className="pl-9" aria-label="Find a feature" />
        </div>
        {allowInherit && (
          <Button size="sm" variant={onlyCustom ? "default" : "ghost"} onClick={() => setOnlyCustom(!onlyCustom)} disabled={!customCount && !onlyCustom}>
            Set by hand{customCount ? ` (${customCount})` : ""}
          </Button>
        )}
        {allowInherit && !disabled && customCount > 0 && <Button size="sm" variant="ghost" onClick={() => onChange({})}>Clear all</Button>}
      </div>
      {groups.length === 0 && <div className="rounded-card border border-dashed border-border p-6 text-center text-body text-muted-foreground">All caught up. Nothing matches.</div>}
      {groups.map((g) => {
        const shown = isOpen(g.name, g.modules);
        const keys = g.modules.map((m) => m.key);
        const given = g.modules.filter((m) => chosen(m.key).c !== "none").length;
        return (
          <section key={g.name} className="rounded-card border border-border bg-card">
            <div className="flex items-center gap-2 px-3 py-2.5">
              <button type="button" onClick={() => flip(g.name, shown)} aria-expanded={shown} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                {shown ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                <span className="text-label text-foreground">{g.name}</span>
                <span className="text-caption text-muted-foreground">{given} of {g.modules.length} on</span>
              </button>
              {!disabled && shown && (
                <Select value="" onValueChange={(v) => setOne(keys, v as Choice)}>
                  <SelectTrigger className="h-8 w-[150px] text-caption"><SelectValue placeholder="Set all to..." /></SelectTrigger>
                  <SelectContent>{CHOICES.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            {shown && (
              <div className="divide-y divide-border border-t border-border">
                {g.modules.map((m: AccessModule) => {
                  const { c, custom, from } = chosen(m.key);
                  return (
                    <div key={m.key} className="grid items-center gap-x-4 gap-y-2 px-3 py-3 @lg:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-body font-medium text-foreground">
                          {m.label}
                          {m.restricted && <span className="text-caption font-normal text-muted-foreground">money or access</span>}
                          {custom && <span className="text-caption font-normal text-primary">set by hand</span>}
                        </div>
                        <div className="text-caption text-muted-foreground">{m.description}</div>
                        {allowInherit && !custom && from && <div className="text-caption text-muted-foreground">From {from}</div>}
                        {custom && !disabled && <button type="button" className="text-caption text-primary hover:underline" onClick={() => reset([m.key])}>Follow the role instead</button>}
                      </div>
                      <ChoicePick value={c} disabled={disabled} faded={allowInherit && !custom} onPick={(n) => setOne([m.key], n)} />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

const ROLE_CHOICES = [
  { value: "JUNIOR", label: "Employee", hint: "Sees their own attendance, leave, payslips and documents." },
  { value: "TEAM_LEADER", label: "Manager (department head)", hint: "Also looks after their department and the people below them." },
  { value: "SENIOR_MANAGER", label: "Senior manager", hint: "Sees across departments." },
  { value: "HR", label: "HR", hint: "Works in the HR workspace." },
];

/** What the person can do, in one plain sentence per level, so nobody has to read forty rows to know. */
function Summary({ registry, effective }: { registry: AccessRegistry; effective: AccessUserDetail["effective"] }) {
  const by: Record<Choice, string[]> = { none: [], view: [], "edit-below": [], "edit-all": [] };
  for (const m of registry.modules) by[toChoice(effective[m.key])].push(m.label);
  const line = (c: Choice, lead: string) => by[c].length > 0 && (
    <div key={c} className="text-body text-foreground"><strong className="font-medium">{lead}</strong> {by[c].slice(0, 4).join(", ")}{by[c].length > 4 ? ` +${by[c].length - 4} more` : ""}</div>
  );
  return (
    <div className="space-y-1 rounded-card bg-muted/50 px-4 py-3">
      <div className="text-label text-foreground">What they can do now</div>
      {line("edit-all", "Can change everyone's:")}
      {line("edit-below", "Can change their team's:")}
      {line("view", "Can only look at:")}
      {by.none.length > 0 && <div className="text-caption text-muted-foreground">No access to {by.none.length} other feature{by.none.length === 1 ? "" : "s"}.</div>}
    </div>
  );
}

function PeopleTab({ registry, canEdit }: { registry: AccessRegistry; canEdit: boolean }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AccessUserRow[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<AccessUserDetail | null>(null);
  const [own, setOwn] = useState<AccessOwnMap>({});
  const [role, setRole] = useState("JUNIOR");
  const [packs, setPacks] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [fine, setFine] = useState(false);
  const [numbers, setNumbers] = useState<Record<number, SignInNumber>>({});
  const [given, setGiven] = useState<string | null>(null);
  const loadNumbers = useCallback(() => { signInNumbers().then((r) => setNumbers(Object.fromEntries(r.logins.map((l) => [l.id, l])))).catch(() => setNumbers({})); }, []);
  useEffect(() => { loadNumbers(); }, [loadNumbers]);

  useEffect(() => {
    const t = setTimeout(() => hrmsApi.searchAccessUsers(q).then((r) => setRows(r.data ?? [])).catch(() => setRows([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  const open = useCallback((id: number) => {
    setSel(id); setGiven(null); setFine(false);
    hrmsApi.accessUser(id).then((r) => {
      setDetail(r); setOwn(r.own ?? {}); setRole(r.user.role); setPacks(r.user.packs ?? []);
    }).catch((e) => notify.error(e instanceof Error ? e.message : "We couldn't load this person just now. Please try again in a moment."));
  }, []);

  const dirty = useMemo(() => !!detail && (JSON.stringify(own) !== JSON.stringify(detail.own) || role !== detail.user.role || JSON.stringify([...packs].sort()) !== JSON.stringify([...(detail.user.packs ?? [])].sort())), [own, role, packs, detail]);

  async function save() {
    if (!detail) return;
    setSaving(true);
    try {
      const body: { grants: AccessOwnMap; role?: string; packs?: string[] } = { grants: own, packs };
      if (!detail.user.locked && role !== detail.user.role) body.role = role;
      const r = await hrmsApi.saveAccessUser(detail.user.id, body);
      notify.success(r.message || "Saved.");
      open(detail.user.id);
      setRows((x) => x && x.map((u) => (u.id === detail.user.id ? { ...u, role, packs, own: Object.keys(own).length } : u)));
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't save that just now. Please try again.");
    } finally { setSaving(false); }
  }

  const login = detail ? numbers[detail.user.id] : undefined;
  async function resetLoginPin() {
    if (!detail || !(await askConfirm(`Reset the PIN of ${detail.user.name}?`))) return;
    try {
      const out = await resetPin(detail.user.id);
      if (out.startingPin) setGiven(out.startingPin); else notify.success("PIN reset. They use the starting PIN again.");
      loadNumbers();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't reset the PIN just now. Please try again."); }
  }
  const roleHint = ROLE_CHOICES.find((r) => r.value === role)?.hint;

  const roleLabel = (v: string) => ROLE_CHOICES.find((r) => r.value === v)?.label ?? v;
  const packLabel = (k: string) => (registry.packs ?? []).find((p) => p.key === k)?.label ?? k;
  const columns = useMemo<ColumnDef<AccessUserRow, any>[]>(() => [
    { id: "name", header: "Name", accessorFn: (u) => u.name, cell: ({ row }) => (<span className="font-medium text-foreground">{row.original.name}</span>) },
    { id: "department", header: "Department", accessorFn: (u) => u.department ?? "", cell: ({ getValue }) => (getValue() as string) || "-" },
    { id: "designation", header: "Designation", accessorFn: (u) => u.designation ?? "", cell: ({ getValue }) => (getValue() as string) || "-" },
    { id: "role", header: "Role", accessorFn: (u) => roleLabel(u.role).split(" (")[0], cell: ({ getValue }) => getValue() as string },
    { id: "teams", header: "Also works in", accessorFn: (u) => (u.packs ?? []).map(packLabel).join(", "), cell: ({ getValue }) => (getValue() as string) || <span className="text-muted-foreground">-</span> },
    { id: "own", header: "Set by hand", accessorFn: (u) => u.own, cell: ({ getValue }) => ((getValue() as number) > 0 ? <Badge variant="secondary" className="text-caption">{getValue() as number}</Badge> : <span className="text-muted-foreground">-</span>) },
    { id: "signin", header: "Signs in with", enableSorting: false, accessorFn: (u) => numbers[u.id]?.mobile ?? "", cell: ({ getValue }) => <span className="tabular" translate="no">{(getValue() as string) || "-"}</span> },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [numbers, registry]);

  return (
    <>
      <GridTable<AccessUserRow>
        data={rows ?? []}
        columns={columns}
        getRowId={(u) => String(u.id)}
        loading={rows === null}
        loadingText="Loading people..."
        emptyText="No one found."
        onRowClick={(u) => open(u.id)}
        storageKey="access-people"
        toolbar={(
          <div className="relative max-w-sm px-3 py-3">
            <Search className="pointer-events-none absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person" className="pl-9" aria-label="Search people" />
          </div>
        )}
      />

      <ResizableDrawer open={sel !== null} onClose={() => { setSel(null); setDetail(null); }} title={detail?.user.name} subtitle={detail ? `${detail.user.empNo.startsWith("DIR") ? "Senior management" : detail.user.empNo} · ${detail.user.department ?? "-"} · ${detail.user.designation ?? "-"}` : undefined}>
        {!detail && <div className="py-10 text-center text-body text-muted-foreground">Loading...</div>}
        {detail && (
          <div className="space-y-5 px-5 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="text-caption text-muted-foreground">
                {login && (<>Signs in with <span className="tabular text-foreground" translate="no">{login.mobile || "no number yet"}</span> · {login.pinSet ? "PIN set" : <>PIN not set{login.startingPin ? <> · first sign-in PIN <span className="tabular text-foreground" translate="no">{login.startingPin}</span>, then they choose their own</> : ""}</>}{!login.mobile && " · add a mobile number in Employee Master"}</>)}
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {login && <Button size="sm" variant="outline" onClick={resetLoginPin}>Reset PIN</Button>}
                  <PasswordCodeButton empNo={detail.user.empNo} name={detail.user.name} />
                </div>
              )}
            </div>
            {given && (
              <div className="rounded-field border border-warn/40 bg-warn-soft px-3 py-2 text-body">
                Starting PIN for {detail.user.name}: <strong className="tabular tracking-widest" translate="no">{given}</strong>
                <button type="button" className="ml-3 text-caption underline" onClick={() => setGiven(null)}>Hide</button>
              </div>
            )}

            <Summary registry={registry} effective={detail.effective} />

            <div className="grid gap-4">
              <div>
                <div className="mb-1 text-label text-foreground">Their role</div>
                {detail.user.locked ? (
                  <div className="text-body text-muted-foreground">Set by the administrator ({detail.user.role}).</div>
                ) : (
                  <Select value={role} disabled={!canEdit} onValueChange={setRole}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{ROLE_CHOICES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                <div className="mt-1 text-caption text-muted-foreground">{roleHint ? `${roleHint} ` : ""}A new role applies the next time they sign in.</div>
              </div>
              <div>
                <div className="mb-1 text-label text-foreground">Also works in</div>
                <div className="flex flex-wrap gap-2">
                  {(registry.packs ?? []).map((p) => {
                    const on = packs.includes(p.key);
                    return (
                      <button key={p.key} type="button" aria-pressed={on} disabled={!canEdit} title={p.description}
                        onClick={() => setPacks((cur) => (on ? cur.filter((k) => k !== p.key) : [...new Set([...cur, p.key])]))}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-label transition disabled:cursor-not-allowed ${on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                        {on && <Check className="h-3.5 w-3.5" />} {p.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 text-caption text-muted-foreground">Adds that team's usual access on top of the role.</div>
              </div>
            </div>

            <div className="rounded-card border border-border">
              <button type="button" onClick={() => setFine(!fine)} aria-expanded={fine} className="flex w-full items-center gap-2 px-4 py-3 text-left">
                {fine || Object.keys(own).length ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                <span className="text-label text-foreground">Fine-tune features</span>
                <span className="text-caption text-muted-foreground">{Object.keys(own).length ? `${Object.keys(own).length} set by hand` : "following the role (Assets, for example, can be given here)"}</span>
              </button>
              {(fine || Object.keys(own).length > 0) && <div className="border-t border-border p-4"><GrantGrid registry={registry} value={own} onChange={setOwn} allowInherit disabled={!canEdit} effective={detail.effective} /></div>}
            </div>

            {canEdit && (
              <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-2 border-t border-border bg-card py-3">
                <span className="mr-auto text-caption text-muted-foreground">{dirty ? "You have changes that are not saved." : "Everything is saved."}</span>
                <Button variant="outline" size="sm" disabled={!dirty || saving} onClick={() => { setOwn(detail.own); setRole(detail.user.role); setPacks(detail.user.packs ?? []); }}>Discard</Button>
                <Button size="sm" disabled={!dirty || saving} onClick={save}>{saving ? "Saving..." : "Save changes"}</Button>
              </div>
            )}
          </div>
        )}
      </ResizableDrawer>
    </>
  );
}

function TemplateTab({ kind, registry, templates, canEdit, reload }: { kind: "ROLE" | "DEPARTMENT"; registry: AccessRegistry; templates: AccessTemplates; canEdit: boolean; reload: () => void }) {
  const options = kind === "ROLE"
    ? templates.roles.map((r) => ({ key: r.key, label: r.label, custom: r.customised, grants: r.grants }))
    : registry.departments.map((d) => { const t = templates.departments.find((x) => x.key === d); return { key: d, label: d, custom: !!t, grants: t?.grants ?? {} }; });
  const [key, setKey] = useState<string>("");
  const current = options.find((o) => o.key === key);
  const [draft, setDraft] = useState<AccessOwnMap>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (!key && options[0]) setKey(options[0].key); }, [options, key]);
  useEffect(() => { setDraft((current?.grants ?? {}) as AccessOwnMap); }, [key, templates]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = JSON.stringify(draft) !== JSON.stringify(current?.grants ?? {});

  async function save() {
    setSaving(true);
    try {
      const clean = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== "none" && v !== undefined)) as Record<string, AccessGrant>;
      await hrmsApi.saveAccessTemplate(kind, key, clean);
      notify.success("Saved. It applies to everyone with this " + (kind === "ROLE" ? "role" : "department") + " within a few seconds.");
      reload();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that just now. Please try again."); } finally { setSaving(false); }
  }
  async function reset() {
    setSaving(true);
    try {
      await hrmsApi.resetAccessTemplate(kind, key);
      notify.success(kind === "ROLE" ? "Back to the standard setting." : "Department setting removed.");
      reload();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't reset that just now. Please try again."); } finally { setSaving(false); }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[260px]">
            <div className="text-caption text-muted-foreground mb-1">{kind === "ROLE" ? "Role" : "Department"}</div>
            <Select value={key} onValueChange={setKey}>
              <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
              <SelectContent>
                {options.map((o) => <SelectItem key={o.key} value={o.key}>{o.label}{o.custom ? " (customised)" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {canEdit && key && (
            <div className="flex items-center gap-2">
              {dirty && <span className="text-caption text-muted-foreground">Unsaved changes</span>}
              <Button variant="outline" size="sm" disabled={saving || !current?.custom} onClick={reset}>{kind === "ROLE" ? "Back to standard" : "Remove setting"}</Button>
              <Button size="sm" disabled={saving || !dirty} onClick={save}>{saving ? "Saving..." : "Save"}</Button>
            </div>
          )}
        </div>
        {key && <GrantGrid registry={registry} value={draft} onChange={setDraft} allowInherit={false} disabled={!canEdit} />}
      </CardContent>
    </Card>
  );
}

const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function AuditTab() {
  const [rows, setRows] = useState<AccessAuditRow[] | null>(null);
  useEffect(() => { hrmsApi.accessAudit().then((r) => setRows(r.data ?? [])).catch(() => setRows([])); }, []);
  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        {rows === null && <div className="py-8 text-center text-muted-foreground">Loading...</div>}
        {rows?.length === 0 && <div className="py-8 text-center text-muted-foreground">No access changes yet.</div>}
        <div className="divide-y divide-border">
          {rows?.map((r) => (
            <div key={r.id} className="py-3">
              <div className="text-body text-foreground">{r.action}{r.targetName ? ` — ${r.targetName}` : ""}</div>
              <div className="text-caption text-muted-foreground">{r.employeeName ?? "Someone"} · {fmt(r.createdAt)}</div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AccessRolesHrms() {
  const user = getCurrentUser();
  const canEdit = canEditArea(user, "access_roles");
  const [registry, setRegistry] = useState<AccessRegistry | null>(null);
  const [templates, setTemplates] = useState<AccessTemplates | null>(null);
  const loadTemplates = useCallback(() => { hrmsApi.accessTemplates().then(setTemplates).catch(() => undefined); }, []);

  useEffect(() => {
    hrmsApi.accessRegistry().then(setRegistry).catch((e) => notify.error(e instanceof Error ? e.message : "We couldn't load access settings just now. Please try again in a moment."));
    loadTemplates();
  }, [loadTemplates]);

  return (
    <PageContainer title="Access & Roles">
      {!canEdit && (
        <div className="mb-4 rounded-card border border-border bg-muted/50 px-4 py-3 text-body text-foreground">
          You can look at these settings but not change them. Only the person who manages access can.
        </div>
      )}
      {!registry || !templates ? (
        <div className="py-10 text-center text-muted-foreground">Loading...</div>
      ) : (
        <Tabs defaultValue="people">
          <TabsList>
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="roles">Roles</TabsTrigger>
            <TabsTrigger value="departments">Departments</TabsTrigger>
            <TabsTrigger value="audit">Changes</TabsTrigger>
            {canEdit && <TabsTrigger value="senior">Senior management</TabsTrigger>}
          </TabsList>
          {canEdit && <TabsContent value="senior" className="mt-4"><SeniorLogins /></TabsContent>}
          <TabsContent value="people" className="mt-4"><PeopleTab registry={registry} canEdit={canEdit} /></TabsContent>
          <TabsContent value="roles" className="mt-4"><TemplateTab kind="ROLE" registry={registry} templates={templates} canEdit={canEdit} reload={loadTemplates} /></TabsContent>
          <TabsContent value="departments" className="mt-4"><TemplateTab kind="DEPARTMENT" registry={registry} templates={templates} canEdit={canEdit} reload={loadTemplates} /></TabsContent>
          <TabsContent value="audit" className="mt-4"><AuditTab /></TabsContent>
        </Tabs>
      )}
    </PageContainer>
  );
}
