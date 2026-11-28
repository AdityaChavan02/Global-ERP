import { useCallback, useEffect, useMemo, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Checkbox } from "../ui/checkbox";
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

type Choice = "inherit" | "none" | "view" | "edit-all" | "edit-below";
const CHOICE_LABEL: Record<Choice, string> = {
  inherit: "As per role and department",
  none: "No access",
  view: "View only",
  "edit-all": "View and edit, everyone",
  "edit-below": "View and edit, only people below",
};

const toChoice = (v: AccessGrant | "none" | undefined): Choice =>
  v === undefined ? "inherit" : v === "none" ? "none" : v.level === "view" ? "view" : v.scope === "BELOW" ? "edit-below" : "edit-all";
const fromChoice = (c: Choice): AccessGrant | "none" | undefined =>
  c === "inherit" ? undefined : c === "none" ? "none" : c === "view" ? { level: "view", scope: "ALL" } : { level: "edit", scope: c === "edit-below" ? "BELOW" : "ALL" };
const describe = (g?: { level: string; scope: string }) =>
  !g ? "No access" : g.level === "view" ? "View only" : g.scope === "BELOW" ? "View and edit, only people below" : "View and edit, everyone";

interface GridProps {
  registry: AccessRegistry;
  value: AccessOwnMap;
  onChange: (next: AccessOwnMap) => void;
  /** A template has no "inherit" choice; a person does. */
  allowInherit: boolean;
  disabled: boolean;
  /** Person view: what they actually get now, and where it comes from. */
  effective?: AccessUserDetail["effective"];
}

function GrantGrid({ registry, value, onChange, allowInherit, disabled, effective }: GridProps) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const choices: Choice[] = allowInherit ? ["inherit", "none", "view", "edit-all", "edit-below"] : ["none", "view", "edit-all", "edit-below"];

  const set = (keys: string[], c: Choice) => {
    const next: AccessOwnMap = { ...value };
    for (const k of keys) {
      const g = fromChoice(c);
      if (g === undefined) delete next[k]; else next[k] = g;
    }
    onChange(next);
  };
  const toggle = (k: string) => setPicked((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const groups = registry.groups.map((g) => ({ name: g, modules: registry.modules.filter((m) => m.group === g) })).filter((g) => g.modules.length);
  const all = registry.modules.map((m) => m.key);

  return (
    <div className="space-y-4">
      {!disabled && (
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-muted/40 px-3 py-2">
          <span className="text-caption text-muted-foreground">
            {picked.size ? `${picked.size} selected. Set them all to:` : "Tick several modules to change them together."}
          </span>
          {picked.size > 0 && (
            <>
              {choices.map((c) => (
                <Button key={c} size="xs" variant="outline" onClick={() => { set([...picked], c); setPicked(new Set()); }}>{CHOICE_LABEL[c]}</Button>
              ))}
              <Button size="xs" variant="ghost" onClick={() => setPicked(new Set())}>Clear</Button>
            </>
          )}
          {picked.size === 0 && (
            <Button size="xs" variant="ghost" onClick={() => setPicked(new Set(all))}>Select all</Button>
          )}
        </div>
      )}

      {groups.map((g) => (
        <div key={g.name}>
          <div className="text-overline text-muted-foreground mb-2">{g.name}</div>
          <div className="divide-y divide-border rounded-card border border-border">
            {g.modules.map((m: AccessModule) => {
              const choice = toChoice(value[m.key]);
              const eff = effective?.[m.key];
              return (
                <div key={m.key} className="grid grid-cols-[auto_1fr] @lg:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(220px,0.9fr)] items-center gap-x-3 gap-y-1 px-3 py-2.5">
                  {!disabled ? <Checkbox checked={picked.has(m.key)} onCheckedChange={() => toggle(m.key)} aria-label={`Select ${m.label}`} /> : <span />}
                  <div className="min-w-0">
                    <div className="text-body font-medium text-foreground flex items-center gap-2">
                      {m.label}
                      {m.restricted && <Badge variant="outline" className="text-caption">Money or access</Badge>}
                    </div>
                    <div className="text-caption text-muted-foreground">{m.description}</div>
                  </div>
                  {effective ? (
                    <div className="col-start-2 @lg:col-start-auto text-caption">
                      <div className="text-foreground">{describe(eff)}</div>
                      <div className="text-muted-foreground">{eff ? `from ${eff.source || "default"}` : "not given by role, department or person"}</div>
                    </div>
                  ) : <span className="hidden @lg:block" />}
                  <div className="col-start-2 @lg:col-start-auto">
                    <Select value={choice} disabled={disabled} onValueChange={(v) => set([m.key], v as Choice)}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {choices.map((c) => <SelectItem key={c} value={c}>{CHOICE_LABEL[c]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const ROLE_CHOICES = [
  { value: "JUNIOR", label: "Junior / Intern" },
  { value: "TEAM_LEADER", label: "Manager (department head)" },
  { value: "SENIOR_MANAGER", label: "Senior manager" },
  { value: "HR", label: "HR" },
];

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

  return (
    <div className="grid gap-6 @3xl:grid-cols-[320px_minmax(0,1fr)]">
      <Card className="border-border h-fit">
        <CardContent className="pt-6 space-y-3">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, department or code" aria-label="Search people" />
          <div className="max-h-[560px] overflow-y-auto divide-y divide-border">
            {rows === null && <div className="py-6 text-center text-muted-foreground text-body">Loading...</div>}
            {rows?.length === 0 && <div className="py-6 text-center text-muted-foreground text-body">No one found.</div>}
            {rows?.map((u) => (
              <button key={u.id} type="button" onClick={() => open(u.id)}
                className={`w-full text-left px-2 py-2.5 rounded-field hover:bg-accent ${sel === u.id ? "bg-accent" : ""}`}>
                <div className="text-body font-medium text-foreground flex items-center gap-2">
                  {u.name}
                  {u.own > 0 && <Badge variant="outline" className="text-caption">{u.own} custom</Badge>}
                </div>
                <div className="text-caption text-muted-foreground">{u.empNo} · {u.department ?? "-"} · {u.designation ?? "-"}</div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6 space-y-5">
          {!detail && <div className="text-body text-muted-foreground py-10 text-center">Choose a person to see and change what they can do.</div>}
          {detail && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-section-title text-foreground">{detail.user.name}</div>
                  <div className="text-caption text-muted-foreground">{detail.user.empNo} · {detail.user.department ?? "-"} · {detail.user.designation ?? "-"}</div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-2">
                    <PasswordCodeButton empNo={detail.user.empNo} name={detail.user.name} />
                    {dirty && <span className="text-caption text-muted-foreground">Unsaved changes</span>}
                    <Button variant="outline" size="sm" disabled={!dirty || saving} onClick={() => { setOwn(detail.own); setRole(detail.user.role); setPacks(detail.user.packs ?? []); }}>Discard</Button>
                    <Button size="sm" disabled={!dirty || saving} onClick={save}>{saving ? "Saving..." : "Save"}</Button>
                  </div>
                )}
              </div>

              <div className="grid gap-4 @md:grid-cols-2">
                <div>
                  <div className="text-caption text-muted-foreground mb-1">Level</div>
                  {detail.user.locked ? (
                    <div className="text-body text-muted-foreground">Set by the administrator ({detail.user.role}).</div>
                  ) : (
                    <Select value={role} disabled={!canEdit} onValueChange={setRole}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{ROLE_CHOICES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                  <div className="text-caption text-muted-foreground mt-1">A new level applies the next time they sign in.</div>
                </div>
                <div>
                  <div className="text-caption text-muted-foreground mb-1">Packs (choose any number)</div>
                  <div className="space-y-1.5">
                    {(registry.packs ?? []).map((p) => (
                      <label key={p.key} className="flex items-start gap-2 cursor-pointer">
                        <Checkbox
                          className="mt-0.5"
                          checked={packs.includes(p.key)}
                          disabled={!canEdit}
                          onCheckedChange={(v) => setPacks((cur) => (v === true ? [...new Set([...cur, p.key])] : cur.filter((k) => k !== p.key)))}
                        />
                        <span>
                          <span className="text-body text-foreground">{p.label}</span>
                          <span className="block text-caption text-muted-foreground">{p.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-caption text-muted-foreground">
                The right-hand choice is this person's own setting. "As per role and department" leaves the module to the role and department settings. The middle column shows what they get today and where it comes from.
              </div>
              <GrantGrid registry={registry} value={own} onChange={setOwn} allowInherit disabled={!canEdit} effective={detail.effective} />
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
      notify.success("Saved. It applies to everyone with this " + (kind === "ROLE" ? "level" : "department") + " within a few seconds.");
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
            <div className="text-caption text-muted-foreground mb-1">{kind === "ROLE" ? "Level" : "Department"}</div>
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
        <div className="text-caption text-muted-foreground">
          {kind === "ROLE"
            ? "This is what everyone at this level gets. A department setting and a person's own setting can add to or replace it."
            : "Added on top of the level for everyone in this department. Leave a department untouched if it needs nothing extra."}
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
      <p className="text-body text-muted-foreground mb-4 max-w-3xl">
        Every feature is a module. Choose who sees it and who can work in it. A change in a module applies within seconds; a new level applies when the person signs in again.
      </p>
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
            <TabsTrigger value="roles">Levels</TabsTrigger>
            <TabsTrigger value="departments">Departments</TabsTrigger>
            <TabsTrigger value="audit">Changes</TabsTrigger>
          </TabsList>
          <TabsContent value="people" className="mt-4"><PeopleTab registry={registry} canEdit={canEdit} /></TabsContent>
          <TabsContent value="roles" className="mt-4"><TemplateTab kind="ROLE" registry={registry} templates={templates} canEdit={canEdit} reload={loadTemplates} /></TabsContent>
          <TabsContent value="departments" className="mt-4"><TemplateTab kind="DEPARTMENT" registry={registry} templates={templates} canEdit={canEdit} reload={loadTemplates} /></TabsContent>
          <TabsContent value="audit" className="mt-4"><AuditTab /></TabsContent>
        </Tabs>
      )}
    </PageContainer>
  );
}
