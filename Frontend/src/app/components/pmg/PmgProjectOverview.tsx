import { useMemo } from "react";
import { useNavigate } from "react-router";
import { Clock, ShieldAlert, Radio, AlertTriangle, ListTodo, ExternalLink } from "lucide-react";
import { Badge } from "../ui/badge";
import { usePmgData, PmgAttentionItem } from "./usePmgData";

/**
 * The PMG Project Overview. Rendered as the landing panel of the PMG Portal
 * (all projects) and, scoped to one `projectId`, inside the project drawer.
 * Three blocks: an 8-cell metric strip (inner dividers only), a combined
 * "needs attention + due this week" table, and an activity table.
 */
export default function PmgProjectOverview({
  projectId,
  onOpenProject,
}: {
  projectId?: string;
  onOpenProject?: (projectId: string) => void;
}) {
  const nav = useNavigate();
  const { board, metrics, attention, tasks, projects, loading } = usePmgData();

  const scoped = projectId ? board.find((r) => r.projectId === projectId) ?? null : null;
  const scopedName = projects.find((p) => p.projectId === projectId)?.projectName;

  const rows: { label: string; value: string; hint?: string }[][] = useMemo(() => {
    if (projectId && scoped) {
      const projTasks = tasks.filter((t) => (t.projectId ?? "") === projectId);
      return [
        [
          { label: "Unassigned", value: String(projTasks.filter((t) => !(t.assignees?.length) && t.status !== "COMPLETE").length), hint: "tasks" },
          { label: "In progress", value: String(projTasks.filter((t) => t.status === "IN_PROGRESS").length), hint: "tasks" },
          { label: "Completed", value: String(projTasks.filter((t) => t.status === "COMPLETE").length), hint: "tasks" },
          { label: "On hold", value: String(projTasks.filter((t) => t.status === "ON_HOLD" || t.status === "AT_RISK").length), hint: "tasks" },
        ],
        [
          { label: "Drawings issued", value: `${scoped.issuedTotal} / ${scoped.plannedTotal}`, hint: `${scoped.pct}% complete` },
          { label: "Overdue drawings", value: String(scoped.overdueTotal), hint: scoped.overdueTotal > 0 ? "needs PMG push" : "all clear" },
          { label: "Open risks", value: String(scoped.highRisk), hint: scoped.highRisk > 0 ? "high severity" : "none high" },
          { label: "Next target", value: scoped.nextDl ?? "-", hint: scoped.health },
        ],
      ];
    }
    return [
      [
        { label: "Unassigned", value: String(metrics.unassigned), hint: "tasks" },
        { label: "In progress", value: String(metrics.inProgress), hint: "tasks" },
        { label: "Completed", value: String(metrics.completed), hint: "tasks" },
        { label: "On hold", value: String(metrics.onHold), hint: "tasks" },
      ],
      [
        { label: "Active projects", value: String(metrics.activeProjects), hint: `${metrics.delayed} delayed, ${metrics.atRisk} at risk` },
        { label: "Drawings issued", value: `${metrics.issued} / ${metrics.planned}`, hint: `${metrics.planned > 0 ? Math.round((metrics.issued / metrics.planned) * 100) : 0}% complete` },
        { label: "Overdue drawings", value: String(metrics.overdueDrawings), hint: metrics.overdueDrawings > 0 ? "needs PMG push" : "all clear" },
        { label: "Open risks", value: String(metrics.openRisks), hint: metrics.highRisk > 0 ? `${metrics.highRisk} high severity` : "none high" },
      ],
    ];
  }, [projectId, scoped, metrics, tasks]);

  const combined: PmgAttentionItem[] = useMemo(() => {
    const list = projectId ? attention.filter((a) => a.projectId === projectId) : attention;
    return list.slice(0, 12);
  }, [attention, projectId]);

  const activity = useMemo(() => {
    const src = projectId ? tasks.filter((t) => (t.projectId ?? "") === projectId) : tasks;
    return [...src]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 12)
      .map((t) => ({
        owner: t.assignees?.[0]?.employeeId ?? "Unassigned",
        update: `${t.title} - ${t.status.replace(/_/g, " ").toLowerCase()}`,
        time: new Date(t.updated_at),
        taskId: t.id,
      }));
  }, [tasks, projectId]);

  const kindIcon = (k: PmgAttentionItem["kind"]) =>
    k === "overdue" ? Clock : k === "risk" ? AlertTriangle : ListTodo;

  return (
    <div className="space-y-5">
      {scopedName && (
        <div className="text-section text-foreground">{scopedName} - overview</div>
      )}

      {/* Metric strip: one container, 4 x 2, inner dividers only */}
      <div className="rounded-card border border-border bg-card overflow-hidden">
        {rows.map((row, ri) => (
          <div key={ri} className={`grid grid-cols-2 md:grid-cols-4 ${ri > 0 ? "border-t border-border" : ""}`}>
            {row.map((cell, ci) => (
              <div
                key={cell.label}
                className={`px-4 py-3.5 ${ci > 0 ? "border-l border-border" : ""}`}
              >
                <div className="text-overline text-muted-foreground">{cell.label}</div>
                <div className="text-metric text-foreground tabular mt-1 leading-none">{cell.value}</div>
                {cell.hint && <div className="text-caption text-muted-foreground mt-1">{cell.hint}</div>}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="flex flex-col lg:flex-row gap-5 items-stretch">
        {/* Combined attention + due table */}
        <div className="lg:w-[68%] min-w-0">
          <div className="rounded-card border border-border bg-card overflow-hidden h-full flex flex-col">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
              <ShieldAlert className="w-4 h-4 text-primary" />
              <span className="text-label text-foreground">Needs PMG attention</span>
              <span className="text-caption text-muted-foreground">{combined.length} open</span>
            </div>
            <div className="overflow-x-auto flex-1 min-h-[300px]">
              <table className="w-full text-caption">
                <thead>
                  <tr className="text-overline text-muted-foreground">
                    <th className="text-left font-bold px-4 py-2">Item</th>
                    <th className="text-left font-bold px-4 py-2">Project / owner</th>
                    <th className="text-left font-bold px-4 py-2">Linked</th>
                    <th className="text-left font-bold px-4 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">Loading.</td></tr>
                  ) : combined.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">All caught up.</td></tr>
                  ) : (
                    combined.map((a, i) => {
                      const Icon = kindIcon(a.kind);
                      return (
                        <tr
                          key={i}
                          onClick={() => a.href && nav(a.href)}
                          className={`border-t border-border ${a.href ? "cursor-pointer hover:bg-muted/40" : ""}`}
                        >
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${a.kind === "overdue" ? "text-crit" : a.kind === "risk" ? "text-warn" : "text-muted-foreground"}`} />
                              <span className="text-foreground truncate">{a.title}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-muted-foreground truncate">{a.detail}</td>
                          <td className="px-4 py-2.5">
                            {a.href ? (
                              <span className="inline-flex items-center gap-1 text-primary"><ExternalLink className="w-3 h-3" /> open</span>
                            ) : (
                              <span className="text-muted-foreground/50">-</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge variant={a.kind === "overdue" ? "critical" : a.kind === "risk" ? "warning" : "secondary"}>{a.meta}</Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Activity table */}
        <div className="lg:w-[32%] min-w-0">
          <div className="rounded-card border border-border bg-card overflow-hidden h-full flex flex-col">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
              <Radio className="w-4 h-4 text-muted-foreground" />
              <span className="text-label text-foreground">Activity</span>
              <span className="text-caption text-muted-foreground ml-auto">audit log</span>
            </div>
            <div className="overflow-x-auto flex-1 min-h-[300px]">
              <table className="w-full text-caption">
                <thead>
                  <tr className="text-overline text-muted-foreground">
                    <th className="text-left font-bold px-4 py-2">Owner</th>
                    <th className="text-left font-bold px-4 py-2">Activity update</th>
                    <th className="text-left font-bold px-4 py-2">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.length === 0 ? (
                    <tr><td colSpan={3} className="px-4 py-10 text-center text-muted-foreground">No activity yet.</td></tr>
                  ) : (
                    activity.map((row, i) => (
                      <tr
                        key={i}
                        onClick={() => nav(`/tasks?task=${row.taskId}`)}
                        className="border-t border-border cursor-pointer hover:bg-muted/40"
                      >
                        <td className="px-4 py-2.5 text-foreground whitespace-nowrap">{row.owner}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{row.update}</td>
                        <td className="px-4 py-2.5 text-muted-foreground tabular whitespace-nowrap">
                          {row.time.toLocaleDateString(undefined, { day: "2-digit", month: "short" })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {!projectId && onOpenProject && board.length > 0 && (
        <div className="text-caption text-muted-foreground">
          Open a project from the <button onClick={() => nav("/pmg-projects")} className="text-primary hover:underline">Projects</button> tab to see it at this level of detail.
        </div>
      )}
    </div>
  );
}
