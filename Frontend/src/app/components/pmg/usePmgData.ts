import { useEffect, useMemo, useState } from "react";
import { tasksApi, Task } from "../../services/tasksApi";
import { isOverdue } from "../tasks/taskMeta";

/**
 * Shared PMG data layer for the PMG Portal, the Projects view and the
 * per-project drawer. Fetches the register once and derives the same
 * board / metrics everywhere, so a project reads identically wherever it
 * is opened. Read-only - writes still go through the individual screens.
 */

export interface PmgProject {
  srNo: number;
  projectId: string;
  projectName: string;
  orgCode?: string;
  architecture: number;
  structural: number;
  mechanical: number;
  electrical: number;
  pheFf: number;
  totalDrawings: number;
  departmentScopes?: { department: string; subDisciplines: string[] }[];
}

export interface PmgDeliverable {
  id: string;
  projectId: string;
  department: string;
  drawingNo: string;
  description: string;
  status: string;
  deadline: string | null;
  revision?: string;
  assignedTo?: string;
}

export interface PmgPremortem {
  id: string;
  projectId: string;
  riskDescription: string;
  severity: "High" | "Medium" | "Low";
  owner: string;
  targetDate?: string;
  mitigationPlan?: string;
}

export interface PmgWwwItem {
  id?: string;
  projectId: string;
  projectName: string;
  what: string;
  byWhen: string;
  byWho: string;
  status: "Pending" | "In Progress" | "Completed";
}

const DEPTS: { key: string; label: string; field: keyof PmgProject }[] = [
  { key: "Architecture", label: "Architecture", field: "architecture" },
  { key: "Structural", label: "Structural", field: "structural" },
  { key: "Mechanical", label: "Mechanical", field: "mechanical" },
  { key: "Electrical", label: "Electrical", field: "electrical" },
  { key: "PHE&FF", label: "PHE & FF", field: "pheFf" },
];

const isIssued = (s: string) => s === "Issued" || s === "Approved";

const deptInScope = (p: PmgProject, deptKey: string) => {
  if (!p.departmentScopes) return true;
  return p.departmentScopes.some((r) => r.department === deptKey);
};

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export interface PmgBoardRow {
  projectId: string;
  projectName: string;
  disciplines: {
    key: string;
    label: string;
    planned: number;
    issued: number;
    overdue: number;
    inScope: boolean;
  }[];
  plannedTotal: number;
  issuedTotal: number;
  overdueTotal: number;
  pct: number;
  health: "delayed" | "risk" | "ok";
  nextDl: string | null;
  highRisk: number;
  latestActivity: string | null;
  blocker: string | null;
}

export interface PmgAttentionItem {
  kind: "overdue" | "risk" | "action";
  title: string;
  detail: string;
  meta: string;
  projectId: string;
  href: string | null;
}

export function usePmgData() {
  const [projects, setProjects] = useState<PmgProject[]>([]);
  const [deliverables, setDeliverables] = useState<PmgDeliverable[]>([]);
  const [premortems, setPremortems] = useState<PmgPremortem[]>([]);
  const [wwwItems, setWwwItems] = useState<PmgWwwItem[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = () => {
    Promise.all([
      getJson("/api/pmg/projects"),
      getJson("/api/pmg/deliverables"),
      getJson("/api/pmg/premortems"),
      getJson("/api/pmg/www-items"),
      tasksApi.list({}).catch(() => ({ tasks: [] as Task[] })),
    ]).then(([pj, dl, pm, www, tk]) => {
      if (pj?.success && Array.isArray(pj.projects)) setProjects(pj.projects as PmgProject[]);
      if (dl?.success && Array.isArray(dl.deliverables)) setDeliverables(dl.deliverables as PmgDeliverable[]);
      if (pm?.success && Array.isArray(pm.premortems)) setPremortems(pm.premortems as PmgPremortem[]);
      if (www?.success && Array.isArray(www.wwwItems)) setWwwItems(www.wwwItems as PmgWwwItem[]);
      setTasks((tk as { tasks?: Task[] }).tasks ?? []);
      setLoading(false);
    });
  };

  useEffect(reload, []);

  const board = useMemo<PmgBoardRow[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return projects.map((p) => {
      const projDeliv = deliverables.filter((d) => d.projectId === p.projectId);
      const disciplines = DEPTS.map((dep) => {
        const all = projDeliv.filter((d) => d.department === dep.key);
        const issued = all.filter((d) => isIssued(d.status)).length;
        const overdue = all.filter(
          (d) => !isIssued(d.status) && d.deadline && new Date(d.deadline) < today,
        ).length;
        const planned = Math.max(Number(p[dep.field]) || 0, all.length);
        return { key: dep.key, label: dep.label, planned, issued, overdue, inScope: deptInScope(p, dep.key) };
      });
      const plannedTotal = disciplines.reduce((n, d) => n + d.planned, 0) || p.totalDrawings || 0;
      const issuedTotal = disciplines.reduce((n, d) => n + d.issued, 0);
      const overdueTotal = disciplines.reduce((n, d) => n + d.overdue, 0);
      const highRisk = premortems.filter((r) => r.projectId === p.projectId && r.severity === "High").length;
      const pct = plannedTotal > 0 ? Math.round((issuedTotal / plannedTotal) * 100) : 0;
      const health: PmgBoardRow["health"] = overdueTotal > 0 ? "delayed" : highRisk > 0 ? "risk" : "ok";
      const nextDl =
        projDeliv
          .filter((d) => !isIssued(d.status) && d.deadline && new Date(d.deadline) >= today)
          .map((d) => d.deadline as string)
          .sort()[0] || null;

      const overdueDeliv = projDeliv
        .filter((d) => !isIssued(d.status) && d.deadline && new Date(d.deadline) < today)
        .sort((a, b) => (a.deadline! < b.deadline! ? -1 : 1))[0];
      const openWww = wwwItems.find((w) => w.projectId === p.projectId && w.status !== "Completed");
      const blocker = overdueDeliv
        ? `${overdueDeliv.drawingNo} ${overdueDeliv.description} overdue`
        : openWww
          ? openWww.what
          : highRisk > 0
            ? premortems.find((r) => r.projectId === p.projectId && r.severity === "High")?.riskDescription ?? null
            : null;

      const projTasks = tasks
        .filter((t) => (t.projectId ?? "") === p.projectId)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      const latestActivity = projTasks[0]
        ? `${projTasks[0].title} moved to ${projTasks[0].status.replace(/_/g, " ").toLowerCase()}`
        : null;

      return {
        projectId: p.projectId,
        projectName: p.projectName,
        disciplines,
        plannedTotal,
        issuedTotal,
        overdueTotal,
        pct,
        health,
        nextDl,
        highRisk,
        latestActivity,
        blocker,
      };
    });
  }, [projects, deliverables, premortems, wwwItems, tasks]);

  const metrics = useMemo(() => {
    const unassigned = tasks.filter((t) => !(t.assignees && t.assignees.length > 0) && t.status !== "COMPLETE").length;
    const inProgress = tasks.filter((t) => t.status === "IN_PROGRESS").length;
    const completed = tasks.filter((t) => t.status === "COMPLETE").length;
    const onHold = tasks.filter((t) => t.status === "ON_HOLD" || t.status === "AT_RISK").length;
    return {
      unassigned,
      inProgress,
      completed,
      onHold,
      activeProjects: projects.length,
      delayed: board.filter((r) => r.health === "delayed").length,
      atRisk: board.filter((r) => r.health === "risk").length,
      issued: board.reduce((n, r) => n + r.issuedTotal, 0),
      planned: board.reduce((n, r) => n + r.plannedTotal, 0),
      overdueDrawings: board.reduce((n, r) => n + r.overdueTotal, 0),
      openRisks: premortems.length,
      highRisk: premortems.filter((r) => r.severity === "High").length,
    };
  }, [tasks, projects, board, premortems]);

  const attention = useMemo<PmgAttentionItem[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekAhead = new Date(today);
    weekAhead.setDate(weekAhead.getDate() + 7);
    const out: PmgAttentionItem[] = [];

    for (const t of tasks) {
      if (!t.dueDate || t.status === "COMPLETE") continue;
      if (!isOverdue(t) && new Date(t.dueDate) > weekAhead) continue;
      const proj = projects.find((p) => p.projectId === (t.projectId ?? ""));
      out.push({
        kind: "action",
        title: t.title,
        detail: proj ? proj.projectName : "Task",
        meta: isOverdue(t) ? "overdue" : "due this week",
        projectId: proj?.projectId ?? "",
        href: `/tasks?task=${t.id}`,
      });
    }
    for (const d of deliverables) {
      if (isIssued(d.status) || !d.deadline) continue;
      const dl = new Date(d.deadline);
      if (isNaN(dl.getTime()) || dl >= today) continue;
      const days = Math.round((today.getTime() - dl.getTime()) / 86400000);
      const proj = projects.find((p) => p.projectId === d.projectId);
      out.push({
        kind: "overdue",
        title: `${d.drawingNo} ${d.description}`,
        detail: `${proj?.projectName ?? d.projectId} - ${d.department}`,
        meta: `${days} day${days === 1 ? "" : "s"} overdue`,
        projectId: d.projectId,
        href: null,
      });
    }
    for (const r of premortems) {
      if (r.severity !== "High") continue;
      const proj = projects.find((p) => p.projectId === r.projectId);
      out.push({
        kind: "risk",
        title: r.riskDescription,
        detail: `${proj?.projectName ?? r.projectId} - owner ${r.owner}`,
        meta: r.targetDate ? `target ${r.targetDate}` : "high severity",
        projectId: r.projectId,
        href: null,
      });
    }
    for (const w of wwwItems) {
      if (w.status === "Completed" || !w.byWhen) continue;
      const bw = new Date(w.byWhen);
      if (isNaN(bw.getTime()) || bw >= today) continue;
      const days = Math.round((today.getTime() - bw.getTime()) / 86400000);
      out.push({
        kind: "action",
        title: w.what,
        detail: `${w.projectName} - ${w.byWho}`,
        meta: `action ${days}d late`,
        projectId: w.projectId,
        href: null,
      });
    }
    const rank = { overdue: 0, risk: 1, action: 2 };
    return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
  }, [tasks, deliverables, premortems, wwwItems, projects]);

  return { projects, deliverables, premortems, wwwItems, tasks, loading, reload, board, metrics, attention, DEPTS };
}
