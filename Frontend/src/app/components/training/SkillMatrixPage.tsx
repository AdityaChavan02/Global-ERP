import { useCallback, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { Field } from "./shared";

const fail = (e: unknown) => notify.error(e instanceof Error ? e.message : "That did not save.");
export const LEVELS = ["Not rated", "Beginner", "Basic", "Intermediate", "Advanced", "Expert"];
const OPTIONS: [string, string][] = LEVELS.map((name, i) => [String(i), i ? `${i} · ${name}` : name]);

interface Rating { required: number; current: number; reviewDue: boolean }
interface Person { id: string; name: string; designation: string | null; ratings: Record<string, Rating> }
interface Matrix { groups: string[]; group: string; departments: string[]; department: string; skills: { id: string; name: string }[]; people: Person[]; employees: { id: string; name: string }[]; teamOnly?: boolean }
interface History { required: number; current: number; at: string; by: string | null }

/** Excel opens this; a leading = + - @ is quoted so a name can never run as a formula. */
function download(m: Matrix) {
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = [["Employee", "ID", "Designation", ...m.skills.map((s) => s.name)],
    ...m.people.map((p) => [p.name, p.id, p.designation ?? "", ...m.skills.map((s) => { const r = p.ratings[s.id]; return r ? `${r.current} of ${r.required}` : ""; })])];
  const url = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `skill-matrix-${m.group.replace(/\W+/g, "-")}.csv`; a.click();
  URL.revokeObjectURL(url);
}

export default function SkillMatrixPage() {
  const [m, setM] = useState<Matrix | null>(null);
  const [group, setGroup] = useState("");
  const [department, setDepartment] = useState("");
  const [open, setOpen] = useState<{ empId: string; skillId: string } | null>(null);
  const [rate, setRate] = useState({ required: "3", current: "1" });
  const [history, setHistory] = useState<History[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => request<any>(`/training/matrix?group=${encodeURIComponent(group)}&department=${encodeURIComponent(department)}`).then((r) => setM(r as Matrix)).catch(fail), [group, department]);
  useEffect(() => { void load(); }, [load]);

  const show = (empId: string, skillId: string, r?: Rating) => {
    setOpen({ empId, skillId }); setHistory([]);
    setRate({ required: String(r?.required ?? 3), current: String(r?.current ?? 0) });
    if (empId && skillId) request<any>(`/training/skill-history/${encodeURIComponent(empId)}/${skillId}`).then((x) => {
      setHistory(x.history);
      // A person outside the table on screen may already be rated: start from that, not from the defaults.
      if (!r && x.history[0]) setRate({ required: String(x.history[0].required), current: String(x.history[0].current) });
    }).catch(fail);
  };
  const save = async () => {
    if (!open?.empId || !open.skillId) return notify.error("Choose the person and the skill.");
    setBusy(true);
    try {
      await request(`/training/employee-skills`, { method: "PUT", body: JSON.stringify({ employeeId: open.empId, skillId: open.skillId, requiredLevel: Number(rate.required), currentLevel: Number(rate.current) }) });
      notify.success("Rating saved"); setOpen(null); await load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const loadStandard = () => request<any>(`/training/skills/standard`, { method: "POST" }).then((r) => { notify.success(r.added ? `${r.added} skills added` : "All standard skills are already on the list"); return load(); }).catch(fail);

  const gaps = m ? m.people.reduce((n, p) => n + m.skills.filter((s) => { const r = p.ratings[s.id]; return r && r.current < r.required; }).length, 0) : 0;
  const person = m?.employees.find((e) => e.id === open?.empId);
  const skill = m?.skills.find((s) => s.id === open?.skillId);

  return (
    <PageContainer title="Skill matrix" actions={<div className="flex flex-wrap gap-2">
      {!m?.teamOnly && <Button variant="outline" onClick={loadStandard}>Add standard skills</Button>}
      <Button variant="outline" disabled={!m?.people.length} onClick={() => m && download(m)}>Download for Excel</Button>
      <Button disabled={!m?.skills.length} onClick={() => show("", "")}>Rate a person</Button>
    </div>}>
      {!m ? <p className="text-body text-muted-foreground">Loading...</p> : !m.groups.length ? <p className="text-body text-muted-foreground">No skills yet. Press "Add standard skills" to load the four department lists.</p> : (
        <div className="space-y-4">
          <div className="grid max-w-xl gap-3 sm:grid-cols-2">
            <Field label="Skill list" value={m.group} onChange={(v) => v && setGroup(v)} options={m.groups} />
            <Field label="People in department" value={m.department} onChange={setDepartment} options={m.departments} />
          </div>
          <p className="text-caption text-muted-foreground">Each cell is current level / required level. Red is a gap; a dot means the six-monthly review is due. {gaps} {gaps === 1 ? "gap" : "gaps"} shown.</p>
          {!m.people.length ? <p className="text-body text-muted-foreground">{m.department ? "Nobody in this department." : "Nobody is rated on this list yet. Choose a department, or press Rate a person."}</p> : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full border-collapse text-body">
                <thead><tr>
                  <th className="sticky left-0 z-10 min-w-44 bg-card px-3 py-2 text-left">Employee</th>
                  {m.skills.map((s) => <th key={s.id} className="min-w-28 border-l border-border px-2 py-2 text-left align-bottom text-caption font-medium">{s.name}</th>)}
                </tr></thead>
                <tbody>
                  {m.people.map((p) => (
                    <tr key={p.id} className="border-t border-border">
                      <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal"><div>{p.name}</div><div className="text-caption text-muted-foreground">{p.designation ?? p.id}</div></th>
                      {m.skills.map((s) => {
                        const r = p.ratings[s.id];
                        return (
                          <td key={s.id} className="border-l border-border p-1">
                            <button type="button" aria-label={`${p.name}, ${s.name}: ${r ? `level ${r.current} of ${r.required}` : "not rated"}`} onClick={() => show(p.id, s.id, r)}
                              className={`h-9 w-full rounded-field text-center ${!r ? "text-muted-foreground" : r.current < r.required ? "bg-destructive/10 text-destructive" : "bg-success/10"}`}>
                              {r ? `${r.current} / ${r.required}${r.reviewDue ? " •" : ""}` : "-"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <ResizableDrawer open={!!open} onClose={() => setOpen(null)} title={person && skill ? `${person.name} · ${skill.name}` : "Rate a person"}>
        {open && m && (
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Person" value={open.empId} onChange={(v) => show(v, open.skillId, m.people.find((p) => p.id === v)?.ratings[open.skillId])} options={m.employees.map((e) => [e.id, `${e.name} (${e.id})`] as [string, string])} />
              <Field label="Skill" value={open.skillId} onChange={(v) => show(open.empId, v, m.people.find((p) => p.id === open.empId)?.ratings[v])} options={m.skills.map((s) => [s.id, s.name] as [string, string])} />
              <Field label="Level the job needs" value={rate.required} onChange={(v) => v && setRate({ ...rate, required: v })} options={OPTIONS} />
              <Field label="Level today" value={rate.current} onChange={(v) => v && setRate({ ...rate, current: v })} options={OPTIONS} />
            </div>
            <div className="flex justify-end"><Button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save rating"}</Button></div>
            {history.length > 0 && (
              <section className="space-y-1">
                <h3 className="text-section font-semibold">Earlier ratings</h3>
                {history.map((h) => <p key={h.at} className="text-caption text-muted-foreground">{new Date(h.at).toLocaleDateString("en-IN")}: {h.current} of {h.required}{h.by ? ` · ${h.by}` : ""}</p>)}
              </section>
            )}
          </div>
        )}
      </ResizableDrawer>
    </PageContainer>
  );
}
