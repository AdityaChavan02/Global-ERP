import { useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { useNavigate } from "react-router";
import { Clock, ShieldAlert, Radio, AlertTriangle, ListTodo, ExternalLink, BarChart3 } from "lucide-react";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { usePmgData, PmgAttentionItem, PmgBoardRow } from "./usePmgData";
import { usePmgProjectComms } from "./usePmgProjectComms";
import type { Task } from "../../services/tasksApi";

/**
 * The PMG Project Overview. Rendered as the landing panel of the PMG Portal
 * (all projects) and, scoped to one `projectId`, inside the project drawer.
 * Every metric tile, attention row and activity row opens a right sidebar
 * with the records behind that number.
 */

// Per-discipline progress-bar colour (matches the design dashboards).
const DEPT_BAR: Record<string, string> = {
  Architecture: "bg-chart-2",
  Structural: "bg-chart-1",
  Mechanical: "bg-chart-3",
  Electrical: "bg-chart-4",
  "PHE&FF": "bg-chart-5",
};

type Drill =
  | { kind: "tasks"; title: string; rows: Task[] }
  | { kind: "projects"; title: string; rows: PmgBoardRow[] }
  | { kind: "attention"; title: string; rows: PmgAttentionItem[] }
  | { kind: "attention-one"; title: string; item: PmgAttentionItem };

export default function PmgProjectOverview({
  projectId,
  onOpenProject,
}: {
  projectId?: string;
  onOpenProject?: (projectId: string) => void;
}) {
  const nav = useNavigate();
  const { board, metrics, attention, tasks, projects, loading } = usePmgData();
  const { latestWeek, weekUpdates, weekRemark } = usePmgProjectComms(projectId);
  const [drill, setDrill] = useState<Drill | null>(null);

  const scoped = projectId ? board.find((r) => r.projectId === projectId) ?? null : null;
  const scopedName = projects.find((p) => p.projectId === projectId)?.projectName;
  const projTasks = useMemo(
    () => (projectId ? tasks.filter((t) => (t.projectId ?? "") === projectId) : tasks),
    [tasks, projectId],
  );
  const projName = (id: string | null) => (id ? projects.find((p) => p.projectId === id)?.projectName ?? id : "-");

  // Each metric cell knows how to open its own drill-in.
  const openTasks = (title: string, filter: (t: Task) => boolean) => setDrill({ kind: "tasks", title, rows: projTasks.filter(filter) });
  const openProjects = (title: string, rows: PmgBoardRow[]) => setDrill({ kind: "projects", title, rows });
  const openAttention = (title: string, filter: (a: PmgAttentionItem) => boolean) =>
    setDrill({ kind: "attention", title, rows: (projectId ? attention.filter((a) => a.projectId === projectId) : attention).filter(filter) });

  type Cell = { label: string; value: string; hint?: string; onClick?: () => void };
  const rows: Cell[][] = useMemo(() => {
    const taskCells: Cell[] = [
      { label: "Unassigned", value: String(projTasks.filter((t) => !(t.assignees?.length) && t.status !== "COMPLETE").length), hint: "tasks", onClick: () => openTasks("Unassigned tasks", (t) => !(t.assignees?.length) && t.status !== "COMPLETE") },
      { label: "In progress", value: String(projTasks.filter((t) => t.status === "IN_PROGRESS").length), hint: "tasks", onClick: () => openTasks("Tasks in progress", (t) => t.status === "IN_PROGRESS") },
      { label: "Completed", value: String(projTasks.filter((t) => t.status === "COMPLETE").length), hint: "tasks", onClick: () => openTasks("Completed tasks", (t) => t.status === "COMPLETE") },
      { label: "On hold", value: String(projTasks.filter((t) => t.status === "ON_HOLD" || t.status === "AT_RISK").length), hint: "tasks", onClick: () => openTasks("On hold / at risk", (t) => t.status === "ON_HOLD" || t.status === "AT_RISK") },
    ];
    if (projectId && scoped) {
      return [
        taskCells,
        [
          { label: "Drawings issued", value: `${scoped.issuedTotal} / ${scoped.plannedTotal}`, hint: `${scoped.pct}% complete` },
          { label: "Overdue drawings", value: String(scoped.overdueTotal), hint: scoped.overdueTotal > 0 ? "needs PMG push" : "all clear", onClick: () => openAttention("Overdue drawings", (a) => a.kind === "overdue") },
          { label: "Open risks", value: String(scoped.highRisk), hint: scoped.highRisk > 0 ? "high severity" : "none high", onClick: () => openAttention("Open risks", (a) => a.kind === "risk") },
          { label: "Next target", value: scoped.nextDl ?? "-", hint: scoped.health },
        ],
      ];
    }
    return [
      taskCells,
      [
        { label: "Active projects", value: String(metrics.activeProjects), hint: `${metrics.delayed} delayed, ${metrics.atRisk} at risk`, onClick: () => openProjects("Active projects", board) },
        { label: "Drawings issued", value: `${metrics.issued} / ${metrics.planned}`, hint: `${metrics.planned > 0 ? Math.round((metrics.issued / metrics.planned) * 100) : 0}% complete`, onClick: () => openProjects("Projects by drawings issued", [...board].sort((a, b) => b.pct - a.pct)) },
        { label: "Overdue drawings", value: String(metrics.overdueDrawings), hint: metrics.overdueDrawings > 0 ? "needs PMG push" : "all clear", onClick: () => openAttention("Overdue drawings", (a) => a.kind === "overdue") },
        { label: "Open risks", value: String(metrics.openRisks), hint: metrics.highRisk > 0 ? `${metrics.highRisk} high severity` : "none high", onClick: () => openAttention("Open risks", (a) => a.kind === "risk") },
      ],
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, scoped, metrics, projTasks, board, attention]);

  const combined: PmgAttentionItem[] = useMemo(() => {
    const list = projectId ? attention.filter((a) => a.projectId === projectId) : attention;
    return list.slice(0, 12);
  }, [attention, projectId]);

  const activity = useMemo(() => {
    return [...projTasks]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 12)
      .map((t) => ({
        owner: t.assignees?.[0]?.employeeId ?? "Unassigned",
        update: `${t.title} - ${t.status.replace(/_/g, " ").toLowerCase()}`,
        time: new Date(t.updated_at),
        taskId: t.id,
      }));
  }, [projTasks]);

  const kindIcon = (k: PmgAttentionItem["kind"]) =>
    k === "overdue" ? Clock : k === "risk" ? AlertTriangle : ListTodo;

  return (
    <div className="space-y-5">
      {scopedName && <div className="text-section text-foreground">{scopedName} - overview</div>}

      {/* Metric strip: one container, 4 x 2, inner dividers only */}
      <div className="rounded-card border border-border bg-card overflow-hidden">
        {rows.map((row, ri) => (
          <div key={ri} className={`grid grid-cols-2 @lg:grid-cols-4 ${ri > 0 ? "border-t border-border" : ""}`}>
            {row.map((cell, ci) => (
              <button
                key={cell.label}
                type="button"
                disabled={!cell.onClick}
                onClick={cell.onClick}
                className={`text-left px-4 py-3.5 ${ci > 0 ? "border-l border-border" : ""} ${cell.onClick ? "hover:bg-muted/40 transition-colors cursor-pointer" : "cursor-default"}`}
              >
                <div className="text-overline text-muted-foreground">{cell.label}</div>
                <div className="text-metric text-foreground tabular mt-1 leading-none">{cell.value}</div>
                {cell.hint && <div className="text-caption text-muted-foreground mt-1">{cell.hint}</div>}
              </button>
            ))}
          </div>
        ))}
      </div>

      {projectId && scoped && (
        <div className="rounded-card border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" />
            <span className="text-label text-foreground">Department progress</span>
          </div>
          <div className="px-4 py-3">
            <Table className="w-full text-caption table-plain">
              <TableBody>
                {scoped.disciplines.filter((d) => d.inScope).map((d) => {
                  const dp = Math.round((d.issued / Math.max(1, d.planned)) * 100);
                  return (
                    <TableRow key={d.key}>
                      <TableCell className="py-1.5 pr-3 text-muted-foreground whitespace-nowrap w-[110px]">{d.label}</TableCell>
                      <TableCell className="py-1.5 w-full">
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div className={`h-full rounded-full ${DEPT_BAR[d.key] ?? "bg-primary"}`} style={{ width: `${dp}%` }} />
                        </div>
                      </TableCell>
                      <TableCell className={`py-1.5 pl-3 text-right tabular whitespace-nowrap w-[64px] ${d.overdue > 0 ? "text-crit font-semibold" : "text-foreground"}`}>
                        {d.issued}/{d.planned}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {scoped.disciplines.filter((d) => d.inScope).length === 0 && (
                  <TableRow><TableCell className="py-2 text-muted-foreground">No departments in scope.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {projectId && (
        <div className="rounded-card border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <Radio className="w-4 h-4 text-primary" />
            <span className="text-label text-foreground">HOD weekly status &amp; planning</span>
            {latestWeek && <span className="text-caption text-muted-foreground truncate">{latestWeek}</span>}
          </div>
          {weekUpdates.length === 0 && !weekRemark ? (
            <div className="px-4 py-8 text-center text-caption text-muted-foreground">
              No HOD weekly update or delivery-head remark has been filed for this project yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {weekUpdates.map((u) => (
                <div key={u.id} className="px-4 py-3">
                  <div className="text-label text-foreground">{u.department === "PHE&FF" ? "PHE & FF" : u.department}</div>
                  <div className="grid @md:grid-cols-2 gap-x-6 gap-y-1 mt-1">
                    <div>
                      <div className="text-overline text-muted-foreground">Current status</div>
                      <div className="text-caption text-foreground whitespace-pre-wrap">{u.currentStatus || "-"}</div>
                    </div>
                    <div>
                      <div className="text-overline text-muted-foreground">Upcoming plan</div>
                      <div className="text-caption text-foreground whitespace-pre-wrap">{u.upcomingPlan || "-"}</div>
                    </div>
                  </div>
                </div>
              ))}
              {weekRemark && weekRemark.remark && (
                <div className="px-4 py-3 bg-muted/30">
                  <div className="text-overline text-muted-foreground">Delivery head remark</div>
                  <div className="text-caption text-foreground whitespace-pre-wrap mt-0.5">{weekRemark.remark}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col @3xl:flex-row gap-5 items-stretch">
        <div className="lg:w-[68%] min-w-0">
          <div className="rounded-card border border-border bg-card overflow-hidden h-full flex flex-col">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
              <ShieldAlert className="w-4 h-4 text-primary" />
              <span className="text-label text-foreground">Needs PMG attention</span>
              <span className="text-caption text-muted-foreground">{combined.length} open</span>
            </div>
            <div className="overflow-x-auto flex-1 min-h-[300px]">
              <Table className="w-full text-caption">
                <TableHeader>
                  <TableRow className="text-overline text-muted-foreground">
                    <TableHead className="text-left px-4 py-2">Item</TableHead>
                    <TableHead className="text-left px-4 py-2">Project / owner</TableHead>
                    <TableHead className="text-left px-4 py-2">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={3} className="px-4 py-10 text-center text-muted-foreground">Loading.</TableCell></TableRow>
                  ) : combined.length === 0 ? (
                    <TableRow><TableCell colSpan={3} className="px-4 py-10 text-center text-muted-foreground">All caught up.</TableCell></TableRow>
                  ) : (
                    combined.map((a, i) => {
                      const Icon = kindIcon(a.kind);
                      return (
                        <TableRow
                          key={i}
                          onClick={() => setDrill({ kind: "attention-one", title: a.title, item: a })}
                          className="border-t border-border cursor-pointer hover:bg-muted/40"
                        >
                          <TableCell className="px-4 py-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${a.kind === "overdue" ? "text-crit" : a.kind === "risk" ? "text-warn" : "text-muted-foreground"}`} />
                              <span className="text-foreground truncate">{a.title}</span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-2.5 text-muted-foreground truncate">{a.detail}</TableCell>
                          <TableCell className="px-4 py-2.5">
                            <Badge variant={a.kind === "overdue" ? "critical" : a.kind === "risk" ? "warning" : "secondary"}>{a.meta}</Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <div className="lg:w-[32%] min-w-0">
          <div className="rounded-card border border-border bg-card overflow-hidden h-full flex flex-col">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
              <Radio className="w-4 h-4 text-muted-foreground" />
              <span className="text-label text-foreground">Activity</span>
              <span className="text-caption text-muted-foreground ml-auto">audit log</span>
            </div>
            <div className="overflow-x-auto flex-1 min-h-[300px]">
              <Table className="w-full text-caption">
                <TableHeader>
                  <TableRow className="text-overline text-muted-foreground">
                    <TableHead className="text-left px-4 py-2">Owner</TableHead>
                    <TableHead className="text-left px-4 py-2">Activity update</TableHead>
                    <TableHead className="text-left px-4 py-2">Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.length === 0 ? (
                    <TableRow><TableCell colSpan={3} className="px-4 py-10 text-center text-muted-foreground">No activity yet.</TableCell></TableRow>
                  ) : (
                    activity.map((row, i) => (
                      <TableRow key={i} onClick={() => nav(`/tasks?task=${row.taskId}`)} className="border-t border-border cursor-pointer hover:bg-muted/40">
                        <TableCell className="px-4 py-2.5 text-foreground whitespace-nowrap">{row.owner}</TableCell>
                        <TableCell className="px-4 py-2.5 text-muted-foreground">{row.update}</TableCell>
                        <TableCell className="px-4 py-2.5 text-muted-foreground tabular whitespace-nowrap">
                          {row.time.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>

      {!projectId && onOpenProject && board.length > 0 && (
        <div className="text-caption text-muted-foreground">
          Open a project from the <button onClick={() => nav("/pmg-projects")} className="text-primary hover:underline">Projects</button> tab to see it at this level of detail.
        </div>
      )}

      {/* drill-in sidebar */}
      <Dialog open={!!drill} onOpenChange={(o) => { if (!o) setDrill(null); }}>
        <DialogContent resizable resizeKey="global-erp.pmg.overview.drill.width" defaultWidth={440} minWidth={340}>
          <DialogHeader>
            {/* DialogContent renders its own close (X); no second one here. */}
            <DialogTitle className="pr-6">{drill?.title}</DialogTitle>
          </DialogHeader>

          <div className="space-y-1.5 overflow-y-auto">
            {drill?.kind === "tasks" && (
              drill.rows.length === 0 ? <p className="text-caption text-muted-foreground py-6 text-center">Nothing here.</p> :
              drill.rows.map((t) => (
                <button key={t.id} onClick={() => { nav(`/tasks?task=${t.id}`); setDrill(null); }}
                  className="w-full text-left rounded-field border border-border px-3 py-2 hover:bg-muted/40 transition-colors">
                  <div className="text-label text-foreground truncate">{t.title}</div>
                  <div className="text-caption text-muted-foreground flex flex-wrap gap-x-3">
                    <span>{projName(t.projectId)}</span>
                    <span className="capitalize">{t.status.replace(/_/g, " ").toLowerCase()}</span>
                    {t.dueDate && <span>due {t.dueDate}</span>}
                    {t.assignees?.[0] && <span>{t.assignees[0].employeeId}</span>}
                  </div>
                </button>
              ))
            )}
            {drill?.kind === "projects" && drill.rows.map((r) => (
              <button key={r.projectId} onClick={() => { onOpenProject?.(r.projectId); setDrill(null); }}
                className="w-full text-left rounded-field border border-border px-3 py-2 hover:bg-muted/40 transition-colors">
                <div className="text-label text-foreground truncate"><span className="font-mono text-primary">{r.projectId}</span> {r.projectName}</div>
                <div className="text-caption text-muted-foreground flex flex-wrap gap-x-3">
                  <span className={r.health === "delayed" ? "text-crit" : r.health === "risk" ? "text-warn" : "text-good"}>{r.health}</span>
                  <span>{r.issuedTotal}/{r.plannedTotal} issued</span>
                  <span>{r.pct}%</span>
                  {r.overdueTotal > 0 && <span className="text-crit">{r.overdueTotal} overdue</span>}
                </div>
              </button>
            ))}
            {drill?.kind === "attention" && (
              drill.rows.length === 0 ? <p className="text-caption text-muted-foreground py-6 text-center">Nothing here.</p> :
              drill.rows.map((a, i) => (
                <button key={i} onClick={() => { if (a.href) { nav(a.href); setDrill(null); } }}
                  className="w-full text-left rounded-field border border-border px-3 py-2 hover:bg-muted/40 transition-colors">
                  <div className="text-label text-foreground truncate">{a.title}</div>
                  <div className="text-caption text-muted-foreground">{a.detail} · {a.meta}</div>
                </button>
              ))
            )}
            {drill?.kind === "attention-one" && (
              <div className="space-y-3">
                <div>
                  <div className="text-overline text-muted-foreground">Detail</div>
                  <div className="text-body text-foreground">{drill.item.detail}</div>
                </div>
                <div className="flex gap-4">
                  <div><div className="text-overline text-muted-foreground">Kind</div><div className="text-body text-foreground capitalize">{drill.item.kind}</div></div>
                  <div><div className="text-overline text-muted-foreground">Status</div><div className="text-body text-foreground">{drill.item.meta}</div></div>
                </div>
                {drill.item.href && (
                  <button onClick={() => { nav(drill.item.href!); setDrill(null); }}
                    className="inline-flex items-center gap-1.5 rounded-field border border-border px-3 py-1.5 text-label text-foreground hover:bg-muted">
                    <ExternalLink className="w-3.5 h-3.5" /> Open
                  </button>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
