import { useCallback, useEffect, useMemo, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { hrmsApi, AccessGrantMap, AccessModule, AccessRoleTemplate, AccessUser, AccessUserDetail } from "../../services/hrmsApi";

/**
 * Access & Roles. Every feature is a module. For each one: no access, view, or edit, and for either, everyone or only the
 * people below the person in the reporting line. Set for a role, for a department, or for one person (most specific wins).
 */

type Cell = "inherit" | "none" | "view:ALL" | "view:BELOW" | "edit:ALL" | "edit:BELOW";

const toCell = (g: AccessGrantMap[string] | undefined): Cell => (g === undefined ? "inherit" : g === "none" ? "none" : (`${g.level}:${g.scope}` as Cell));
const fromCell = (c: Cell): AccessGrantMap[string] | undefined => {
  if (c === "inherit") return undefined;
  if (c === "none") return "none";
  const [level, scope] = c.split(":") as ["view" | "edit", "ALL" | "BELOW"];
  return { level, scope };
};
const levelWord = (g: { level: string; scope: string }) => `${g.level === "edit" ? "Edit" : "View"} · ${g.scope === "BELOW" ? "people below" : "everyone"}`;

interface GridProps {
  modules: AccessModule[];
  groups: string[];
  value: AccessGrantMap;
  onChange: (next: AccessGrantMap) => void;
  /** Person view: an empty choice means "use the role and department default". */
  allowInherit?: boolean;
  effective?: AccessUserDetail["effective"];
  filter: string;
}

function ModuleGrid({ modules, groups, value, onChange, allowInherit, effective, filter }: GridProps) {
  const set = (key: string, c: Cell) => {
    const next = { ...value };
    const g = fromCell(c);
    if (g === undefined) delete next[key];
    else next[key] = g;
    onChange(next);
  };
  const q = filter.trim().toLowerCase();
  return (
    <div className="space-y-6">
      {groups.map((grp) => {
        const rows = modules.filter((m) => m.group === grp && (!q || `${m.label} ${m.description}`.toLowerCase().includes(q)));
        if (!rows.length) return null;
        return (
          <div key={grp}>
            <div className="text-overline text-muted-foreground mb-2">{grp}</div>
            <div className="divide-y divide-border border border-border rounded-md">
              {rows.map((m) => {
                const cell = toCell(value[m.key]);
                const eff = effective?.[m.key];
                return (
                  <div key={m.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="text-body font-medium text-foreground flex items-center gap-2">
                        {m.label}
                        {m.restricted && <Badge variant="outline" className="text-xs">Restricted</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">{m.description}</div>
                      {effective && (
                        <div className="text-xs mt-0.5">
                          {eff ? (
                            <span className="text-foreground">Currently: {levelWord(eff)} <span className="text-muted-foreground">({eff.source || "own grant"})</span></span>
                          ) : (
                            <span className="text-muted-foreground">Currently: no access</span>
                          )}
                        </div>
                      )}
                    </div>
                    <Select value={cell} onValueChange={(v) => set(m.key, v as Cell)}>
                      <SelectTrigger className="w-[230px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {allowInherit && <SelectItem value="inherit">Use role / department default</SelectItem>}
                        {!allowInherit && <SelectItem value="inherit">No access</SelectItem>}
                        {allowInherit && <SelectItem value="none">No access (take away)</SelectItem>}
                        <SelectItem value="view:ALL">View · everyone</SelectItem>
                        <SelectItem value="view:BELOW">View · only people below</SelectItem>
                        <SelectItem value="edit:ALL">Edit · everyone</SelectItem>
                        <SelectItem value="edit:BELOW">Edit · only people below</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const ROLE_CHOICES = [
  { key: "JUNIOR", label: "Junior / Intern" },
  { key: "TEAM_LEADER", label: "Manager (department head)" },
  { key: "SENIOR_MANAGER", label: "Senior manager" },
  { key: "HR", label: "HR" },
];

function PeopleTab({ modules, groups }: { modules: AccessModule[]; groups: string[] }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<AccessUser[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<AccessUserDetail | null>(null);
  const [draft, setDraft] = useState<AccessGrantMap>({});
  const [role, setRole] = useState("");
  const [hrDept, setHrDept] = useState(false);
  const [filter, setFilter] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => hrmsApi.listAccessUsers(q).then((r) => setList(r.data ?? [])).catch(() => setList([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  const open = useCallback((id: number) => {
    setSel(id);
    hrmsApi.getAccessUser(id).then((d) => {
      setDetail(d);
      setDraft(d.own);
      setRole(d.user.role);
      setHrDept(d.user.hrDepartment);
    }).catch(() => notify.error("Could not open this person."));
  }, []);

  const dirty = useMemo(() => !!detail && (JSON.stringify(draft) !== JSON.stringify(detail.own) || role !== detail.user.role || hrDept !== detail.user.hrDepartment), [detail, draft, role, hrDept]);

  async function save() {
    if (!detail) return;
    setSaving(true);
    try {
      const body: { grants: AccessGrantMap; role?: string; hrDepartment?: boolean } = { grants: draft };
      if (role !== detail.user.role && !detail.user.locked) body.role = role;
      if (hrDept !== detail.user.hrDepartment) body.hrDepartment = hrDept;
      const r = await hrmsApi.saveAccessUser(detail.user.id, body);
      notify.success(r.message || "Saved.");
      open(detail.user.id);
      hrmsApi.listAccessUsers(q).then((x) => setList(x.data ?? [])).catch(() => undefined);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <Card className="border-border">
        <CardContent className="pt-6 space-y-3">
          <Input placeholder="Search by name, department or designation" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-[65vh] overflow-y-auto divide-y divide-border">
            {list === null && <div className="text-body text-muted-foreground py-3">Loading…</div>}
            {list?.length === 0 && <div className="text-body text-muted-foreground py-3">No one found.</div>}
            {list?.map((u) => (
              <button key={u.id} onClick={() => open(u.id)} className={`w-full text-left py-2 px-2 rounded-sm hover:bg-muted ${sel === u.id ? "bg-muted" : ""}`}>
                <div className="text-body font-medium text-foreground">{u.name}</div>
                <div className="text-xs text-muted-foreground">{[u.designation, u.department].filter(Boolean).join(" · ") || u.empNo}</div>
                <div className="flex gap-1 mt-1">
                  <Badge variant="secondary" className="text-xs">{ROLE_CHOICES.find((r) => r.key === u.role)?.label ?? u.role}</Badge>
                  {u.own > 0 && <Badge variant="outline" className="text-xs">{u.own} own {u.own === 1 ? "setting" : "settings"}</Badge>}
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6">
          {!detail ? (
            <div className="text-body text-muted-foreground py-10 text-center">Choose a person to see and change what they can do.</div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-h3 font-semibold text-foreground">{detail.user.name}</div>
                  <div className="text-body text-muted-foreground">{[detail.user.designation, detail.user.department, detail.user.empNo].filter(Boolean).join(" · ")}</div>
                </div>
                <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</Button>
              </div>

              {detail.user.locked && (
                <div className="text-body text-muted-foreground border border-border rounded-md p-3">
                  This is an Admin, Director or System Admin login. Its role is fixed, but you can still give or take away individual modules below.
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-xs text-muted-foreground">Role</div>
                  <Select value={ROLE_CHOICES.some((r) => r.key === role) ? role : ""} onValueChange={setRole} disabled={detail.user.locked}>
                    <SelectTrigger><SelectValue placeholder="Fixed by the administrator" /></SelectTrigger>
                    <SelectContent>{ROLE_CHOICES.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between border border-border rounded-md px-3 py-2">
                  <div>
                    <div className="text-body font-medium text-foreground">Belongs to the HR department</div>
                    <div className="text-xs text-muted-foreground">Gives the HR rights of the HR role</div>
                  </div>
                  <Switch checked={hrDept} onCheckedChange={setHrDept} />
                </div>
              </div>
              <div className="text-xs text-muted-foreground">A change of role or department applies the next time the person signs in. Module changes apply within seconds.</div>

              <div className="flex items-center gap-3">
                <Input className="max-w-xs" placeholder="Find a module" value={filter} onChange={(e) => setFilter(e.target.value)} />
                {Object.keys(draft).length > 0 && <Button variant="outline" size="sm" onClick={() => setDraft({})}>Clear all own settings</Button>}
              </div>
              <ModuleGrid modules={modules} groups={groups} value={draft} onChange={setDraft} allowInherit effective={detail.effective} filter={filter} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function TemplateEditor({ title, subtitle, grants, customised, modules, groups, onSave, onReset }: {
  title: string; subtitle: string; grants: AccessGrantMap; customised: boolean; modules: AccessModule[]; groups: string[];
  onSave: (g: AccessGrantMap) => Promise<void>; onReset?: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<AccessGrantMap>(grants);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(grants), [grants]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(grants);
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-h3 font-semibold text-foreground">{title}</div>
          <div className="text-body text-muted-foreground">{subtitle}</div>
        </div>
        <div className="flex gap-2">
          {onReset && <Button variant="outline" disabled={busy} onClick={() => run(onReset)}>{customised ? "Reset to default" : "Remove"}</Button>}
          <Button disabled={!dirty || busy} onClick={() => run(() => onSave(draft))}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
      <Input className="max-w-xs" placeholder="Find a module" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <ModuleGrid modules={modules} groups={groups} value={draft} onChange={setDraft} filter={filter} />
    </div>
  );
}

function RolesTab({ modules, groups }: { modules: AccessModule[]; groups: string[] }) {
  const [roles, setRoles] = useState<AccessRoleTemplate[]>([]);
  const [key, setKey] = useState("JUNIOR");
  const load = useCallback(() => hrmsApi.accessTemplates().then((r) => setRoles(r.roles)).catch(() => undefined), []);
  useEffect(() => { load(); }, [load]);
  const cur = roles.find((r) => r.key === key);
  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Select value={key} onValueChange={setKey}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{roles.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}{r.customised ? " (customised)" : ""}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {cur && (
        <TemplateEditor
          key={cur.key}
          title={cur.label}
          subtitle="Everyone with this role gets these modules, unless their department or they themselves have a different setting."
          grants={cur.grants} customised={cur.customised} modules={modules} groups={groups}
          onSave={async (g) => { await hrmsApi.saveAccessTemplate("ROLE", cur.key, g); notify.success("Saved."); await load(); }}
          onReset={async () => { await hrmsApi.resetAccessTemplate("ROLE", cur.key); notify.success("Back to the default."); await load(); }}
        />
      )}
    </div>
  );
}

function DepartmentsTab({ modules, groups, departments }: { modules: AccessModule[]; groups: string[]; departments: string[] }) {
  const [saved, setSaved] = useState<{ key: string; grants: AccessGrantMap }[]>([]);
  const [dept, setDept] = useState("");
  const load = useCallback(() => hrmsApi.accessTemplates().then((r) => setSaved(r.departments)).catch(() => undefined), []);
  useEffect(() => { load(); }, [load]);
  const cur = saved.find((d) => d.key === dept);
  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Select value={dept} onValueChange={setDept}>
          <SelectTrigger><SelectValue placeholder="Choose a department" /></SelectTrigger>
          <SelectContent>{departments.map((d) => <SelectItem key={d} value={d}>{d}{saved.some((s) => s.key === d) ? " (configured)" : ""}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {dept ? (
        <TemplateEditor
          key={dept}
          title={dept}
          subtitle="Added on top of each person's role, for everyone in this department."
          grants={cur?.grants ?? {}} customised={!!cur} modules={modules} groups={groups}
          onSave={async (g) => { await hrmsApi.saveAccessTemplate("DEPARTMENT", dept, g); notify.success("Saved."); await load(); }}
          onReset={cur ? async () => { await hrmsApi.resetAccessTemplate("DEPARTMENT", dept); notify.success("Removed."); await load(); } : undefined}
        />
      ) : (
        <div className="text-body text-muted-foreground">Choose a department to give all its people the same modules.</div>
      )}
    </div>
  );
}

export default function AccessRolesHrms() {
  const [modules, setModules] = useState<AccessModule[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [err, setErr] = useState(false);
  useEffect(() => {
    hrmsApi.accessRegistry().then((r) => { setModules(r.modules); setGroups(r.groups); setDepartments(r.departments); }).catch(() => setErr(true));
  }, []);

  return (
    <PageContainer title="Access & Roles">
      <p className="text-body text-muted-foreground mb-4 max-w-3xl">
        Every feature is a module. Give a person, a role or a department no access, view, or edit. Edit can be limited to the people below them in the reporting line. The most specific setting wins: person, then department, then role.
      </p>
      {err ? (
        <div className="text-body text-muted-foreground">You do not have access to this page.</div>
      ) : (
        <Tabs defaultValue="people">
          <TabsList>
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="roles">Roles</TabsTrigger>
            <TabsTrigger value="departments">Departments</TabsTrigger>
          </TabsList>
          <TabsContent value="people" className="pt-4"><PeopleTab modules={modules} groups={groups} /></TabsContent>
          <TabsContent value="roles" className="pt-4"><Card className="border-border"><CardContent className="pt-6"><RolesTab modules={modules} groups={groups} /></CardContent></Card></TabsContent>
          <TabsContent value="departments" className="pt-4"><Card className="border-border"><CardContent className="pt-6"><DepartmentsTab modules={modules} groups={groups} departments={departments} /></CardContent></Card></TabsContent>
        </Tabs>
      )}
    </PageContainer>
  );
}
