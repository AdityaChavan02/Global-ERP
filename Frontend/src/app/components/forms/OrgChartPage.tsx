import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

interface Person { id: string; name: string; designation: string | null; department: string | null; managerId: string | null }

/** Reporting lines from Employee Master. A person whose manager is not in the list starts a line of their own. */
export default function OrgChartPage() {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [department, setDepartment] = useState("");
  useEffect(() => { request<any>("/hr-overview/org").then((r) => setPeople(r.people)).catch((e) => notify.error(e instanceof Error ? e.message : "Could not load.")); }, []);

  const shown = (people ?? []).filter((p) => !department || p.department === department);
  const ids = new Set(shown.map((p) => p.id));
  const departments = [...new Set((people ?? []).map((p) => p.department).filter(Boolean) as string[])].sort();
  const drawn = new Set<string>();

  // A plain function, so who has been drawn is known before the next line is built.
  const node = (p: Person) => {
    // Guards against two people recorded as each other's manager.
    drawn.add(p.id);
    const team = shown.filter((c) => c.managerId === p.id && !drawn.has(c.id));
    const card = (
      <span className="inline-block rounded-field border border-border bg-card px-3 py-2 align-middle">
        <span className="block text-body font-medium text-foreground">{p.name}</span>
        <span className="block text-meta text-muted-foreground">{[p.designation, p.department].filter(Boolean).join(" · ") || p.id}</span>
      </span>
    );
    return (
      <li key={p.id} className="mt-2">
        {team.length ? (
          <details open>
            <summary className="cursor-pointer">{card} <span className="text-meta text-muted-foreground">{team.length} reporting</span></summary>
            <ul className="ml-4 border-l border-border pl-4">{team.map(node)}</ul>
          </details>
        ) : card}
      </li>
    );
  };
  const tree = shown.filter((p) => !p.managerId || !ids.has(p.managerId) || p.managerId === p.id).map(node);
  // Anyone left over sits in a loop of managers; they are still listed once.
  for (const p of shown) if (!drawn.has(p.id)) tree.push(node(p));

  return (
    <PageContainer title="Organisation chart" actions={
      <select aria-label="Department" className="h-9 rounded-field border border-border bg-background px-3 text-body" value={department} onChange={(e) => setDepartment(e.target.value)}>
        <option value="">Whole company</option>
        {departments.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
    }>
      {!people ? <p className="text-body text-muted-foreground">Loading...</p> : (
        <div className="overflow-x-auto">
          <ul>{tree}</ul>
        </div>
      )}
    </PageContainer>
  );
}
