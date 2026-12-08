import SignInNumbers from "./SignInNumbers";
import { useCallback, useEffect, useMemo, useState } from "react";
import SeniorLogins from "./SeniorLogins";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Check, ChevronDown, ChevronRight, Search } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import PasswordCodeButton from "./PasswordCodeButton";
import { getCurrentUser, canEditArea } from "../../utils/auth";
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
  { key: "view", label: "View", hint: "Can look, cannot change anything." },
  { key: "edit-below", label: "Edit team", hint: "Can change only the people who report to them." },
  { key: "edit-all", label: "Edit all", hint: "Can change anyone." },
];
const SAYS: Record<Choice, string> = { none: "no access", view: "view only", "edit-below": "edit their team", "edit-all": "edit everyone" };

const toChoice = (v: AccessGrant | "none" | undefined): Choice =>
  v === undefined || v === "none" ? "none" : v.level === "view" ? "view" : v.scope === "BELOW" ? "edit-below" : "edit-all";
const fromChoice = (c: Choice): AccessGrant | "none" =>
  c === "none" ? "none" : c === "view" ? { level: "view", scope: "ALL" } : { level: "edit", scope: c === "edit-below" ? "BELOW" : "ALL" };

/** One module's four choices as buttons: what is chosen is always in view, no menu to open. */
function Segmented({ value, onPick, disabled, faded }: { value: Choice; onPick: (c: Choice) => void; disabled: boolean; faded: boolean }) {
  return (
    <div role="radiogroup" className="inline-flex w-full overflow-hidden rounded-field border border-border bg-muted/40 p-0.5 @lg:w-auto">
      {CHOICES.map((c) => {
        const on = value === c.key;
        return (
          <button key={c.key} type="button" role="radio" aria-checked={on} disabled={disabled} title={c.hint} onClick={() => onPick(c.key)}
            className={`h-8 flex-1 whitespace-nowrap rounded-[6px] px-2.5 text-caption font-medium transition @lg:flex-none ${on
              ? c.key === "none" ? "bg-card text-muted-foreground shadow-sm" : c.key === "view" ? "bg-card text-foreground shadow-sm" : "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"} ${on && faded ? "opacity-70" : ""} disabled:cursor-not-allowed`}>
            {c.label}
          </button>
        );
      })}
    </div>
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
          <Button size="sm" variant={onlyCustom ? "default" : "outline"} onClick={() => setOnlyCustom(!onlyCustom)} disabled={!customCount && !onlyCustom}>
            Only changed by hand{customCount ? ` (${customCount})` : ""}
          </Button>
        )}
        {allowInherit && !disabled && customCount > 0 && <Button size="sm" variant="ghost" onClick={() => onChange({})}>Follow the role again</Button>}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
        {CHOICES.map((c) => <span key={c.key}><strong className="font-medium text-foreground">{c.label}</strong> · {c.hint}</span>)}
      </div>

      {groups.length === 0 && <div className="rounded-card border border-dashed border-border p-6 text-center text-body text-muted-foreground">Nothing matches.</div>}
      {groups.map((g) => {
        const shown = isOpen(g.name, g.modules);
        const keys = g.modules.map((m) => m.key);
        const given = g.modules.filter((m) => chosen(m.key).c !== "none").length;
        return (
          <section key={g.name} className="rounded-card border border-border">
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
                          {m.restricted && <Badge variant="outline" className="text-caption">Money or access</Badge>}
                          {custom && <Badge variant="secondary" className="text-caption">Set by hand</Badge>}
                        </div>
                        <div className="text-caption text-muted-foreground">{m.description}</div>
                        {allowInherit && !custom && from && <div className="text-caption text-muted-foreground">From {from}. Press a choice to change it.</div>}
                        {custom && !disabled && <button type="button" className="text-caption text-primary hover:underline" onClick={() => reset([m.key])}>Follow the role instead</button>}
                      </div>
                      <Segmented value={c} disabled={disabled} faded={allowInherit && !custom} onPick={(n) => setOne([m.key], n)} />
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
    <div key={c} className="text-body text-foreground"><strong className="font-medium">{lead}</strong> {by[c].slice(0, 6).join(", ")}{by[c].length > 6 ? ` and ${by[c].length - 6} more` : ""}</div>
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

  useEffect(() => {
    const t = setTimeout(() => hrmsApi.searchAccessUsers(q).then((r) => setRows(r.data ?? [])).catch(() => setRows([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  const open = useCallback((id: number) => {
    setSel(id);
    hrmsApi.accessUser(id).then((r) => {
      setDetail(r); setOwn(r.own ?? {}); setRole(r.user.role); setPacks(r.user.packs ?? []);
    }).catch((e) => notify.error(e instanceof Error ? e.message : "Could not load this person."));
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
      notify.error(e instanceof Error ? e.message : "Could not save.");
    } finally { setSaving(false); }
  }

  const roleHint = ROLE_CHOICES.find((r) => r.value === role)?.hint;

  return (
    <div className="grid gap-6 @3xl:grid-cols-[320px_minmax(0,1fr)]">
      <Card className="h-fit border-border">
        <CardContent className="space-y-3 pt-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person" className="pl-9" aria-label="Search people" />
          </div>
          <div className="max-h-[560px] divide-y divide-border overflow-y-auto">
            {rows === null && <div className="py-6 text-center text-body text-muted-foreground">Loading...</div>}
            {rows?.length === 0 && <div className="py-6 text-center text-body text-muted-foreground">No one found.</div>}
            {rows?.map((u) => (
              <button key={u.id} type="button" onClick={() => open(u.id)}
                className={`w-full rounded-field px-2 py-2.5 text-left hover:bg-accent ${sel === u.id ? "bg-accent" : ""}`}>
                <div className="flex items-center gap-2 text-body font-medium text-foreground">
                  {u.name}
                  {u.own > 0 && <Badge variant="secondary" className="text-caption">{u.own} by hand</Badge>}
                </div>
                <div className="text-caption text-muted-foreground">{u.department ?? "-"} · {u.designation ?? "-"}</div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="space-y-5 pt-6">
          {!detail && <div className="py-10 text-center text-body text-muted-foreground">Choose a person on the left to see what they can do.</div>}
          {detail && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-section text-foreground">{detail.user.name}</div>
                  <div className="text-caption text-muted-foreground">{detail.user.empNo} · {detail.user.department ?? "-"} · {detail.user.designation ?? "-"}</div>
                </div>
                {canEdit && <PasswordCodeButton empNo={detail.user.empNo} name={detail.user.name} />}
              </div>

              <Summary registry={registry} effective={detail.effective} />

              <div className="grid gap-4 @md:grid-cols-2">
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

              <GrantGrid registry={registry} value={own} onChange={setOwn} allowInherit disabled={!canEdit} effective={detail.effective} />

              {canEdit && (
                <div className="sticky bottom-0 -mx-6 -mb-6 flex items-center justify-end gap-2 border-t border-border bg-card/95 px-6 py-3 backdrop-blur">
                  <span className="mr-auto text-caption text-muted-foreground">{dirty ? "You have changes that are not saved." : "Everything is saved."}</span>
                  <Button variant="outline" size="sm" disabled={!dirty || saving} onClick={() => { setOwn(detail.own); setRole(detail.user.role); setPacks(detail.user.packs ?? []); }}>Discard</Button>
                  <Button size="sm" disabled={!dirty || saving} onClick={save}>{saving ? "Saving..." : "Save changes"}</Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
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
    } catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); } finally { setSaving(false); }
  }
  async function reset() {
    setSaving(true);
    try {
      await hrmsApi.resetAccessTemplate(kind, key);
      notify.success(kind === "ROLE" ? "Back to the standard setting." : "Department setting removed.");
      reload();
    } catch (e) { notify.error(e instanceof Error ? e.message : "Could not reset."); } finally { setSaving(false); }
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
    hrmsApi.accessRegistry().then(setRegistry).catch((e) => notify.error(e instanceof Error ? e.message : "Could not load access settings."));
    loadTemplates();
  }, [loadTemplates]);

  return (
    <PageContainer title="Access & Roles">
      {!canEdit && (
        <div className="mb-4 rounded-card border border-border bg-muted/50 px-4 py-3 text-body text-foreground">
          You can look at these settings but not change them. Only the person who manages access can.
        </div>
      )}
      <div className="mb-4 empty:hidden"><SignInNumbers /></div>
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
