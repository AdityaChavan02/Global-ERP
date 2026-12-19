import { useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Layers, FileCheck, Kanban, AlertTriangle, BarChart3, ExternalLink, Shield } from "lucide-react";
import { Button } from "../ui/button";
import { useNavigate } from "react-router";
import { Dialog, DialogContent } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { usePmgData } from "./usePmgData";
import PmgProjectOverview from "./PmgProjectOverview";

type DrawerTab = "overview" | "drawings" | "scrum" | "www" | "backlog" | "billing";

const TABS: { id: DrawerTab; label: string; icon: typeof Layers }[] = [
  { id: "overview", label: "Overview", icon: Layers },
  { id: "drawings", label: "Drawings & deliverables", icon: FileCheck },
  { id: "scrum", label: "Weekly scrum", icon: Kanban },
  { id: "www", label: "WWW actions", icon: FileCheck },
  { id: "backlog", label: "Backlog & risks", icon: AlertTriangle },
  { id: "billing", label: "Billing", icon: BarChart3 },
];

/**
 * Per-project drill-down. Opens from any project name or card in the PMG
 * area, as a right-side drawer sized to ~60% of the screen and draggable
 * wider from its left edge. Mirrors the PMG Portal structure, scoped.
 */
export default function PmgProjectDrawer({
  projectId,
  onClose,
  onManageScope,
}: {
  projectId: string | null;
  onClose: () => void;
  onManageScope?: (projectId: string, projectName: string) => void;
}) {
  if (!projectId) return null;
  return <DrawerBody projectId={projectId} onClose={onClose} onManageScope={onManageScope} />;
}

function DrawerBody({
  projectId,
  onClose,
  onManageScope,
}: {
  projectId: string;
  onClose: () => void;
  onManageScope?: (projectId: string, projectName: string) => void;
}) {
  const nav = useNavigate();
  const [tab, setTab] = useState<DrawerTab>("overview");
  const { projects, deliverables, premortems, wwwItems, board } = usePmgData();

  const project = projects.find((p) => p.projectId === projectId) ?? null;
  const row = board.find((b) => b.projectId === projectId) ?? null;

  const projDeliverables = useMemo(
    () => deliverables.filter((d) => d.projectId === projectId),
    [deliverables, projectId],
  );
  const projRisks = premortems.filter((r) => r.projectId === projectId);
  const projWww = wwwItems.filter((w) => w.projectId === projectId);

  const defaultWidth = typeof window !== "undefined" ? Math.round(window.innerWidth * 0.6) : 720;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        resizable
        resizeKey="global-erp.pmg.project.width"
        defaultWidth={defaultWidth}
        minWidth={480}
        className="p-0"
      >
        {project && (
          <>
            <div className="px-6 pt-6 pb-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <span className="font-mono text-caption text-primary bg-primary/10 rounded-field px-2 py-0.5">{project.projectId}</span>
                <h2 className="text-page-title text-foreground">{project.projectName}</h2>
                {row && (
                  row.health === "delayed" ? <Badge variant="critical">Delayed</Badge>
                    : row.health === "risk" ? <Badge variant="warning">At risk</Badge>
                      : <Badge variant="success">On track</Badge>
                )}
                <span className="flex-1" />
                {onManageScope && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => { onClose(); onManageScope(project.projectId, project.projectName); }}
                  >
                    <Shield className="w-3.5 h-3.5" /> Manage scope
                  </Button>
                )}
              </div>
              {row && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-2 text-caption text-muted-foreground">
                  <span><span className="text-foreground font-semibold tabular">{row.issuedTotal}</span> / {row.plannedTotal} issued</span>
                  <span><span className="text-foreground font-semibold tabular">{row.pct}%</span> complete</span>
                  <span className={row.overdueTotal > 0 ? "text-crit font-semibold" : ""}>{row.overdueTotal} overdue</span>
                  {row.nextDl && <span>next target <span className="text-foreground font-semibold">{row.nextDl}</span></span>}
                </div>
              )}
              <div className="flex items-center gap-1 mt-3 -mb-4 overflow-x-auto">
                {TABS.map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id)}
                      className={`flex items-center gap-1.5 px-3 py-2 text-label border-b-2 whitespace-nowrap transition-colors ${
                        tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${tab === t.id ? "text-primary" : "text-muted-foreground/70"}`} />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {tab === "overview" && <PmgProjectOverview projectId={project.projectId} />}

              {tab === "drawings" && (
                <div className="rounded-card border border-border bg-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-border text-label text-foreground">
                    Drawing register + deliverable list ({projDeliverables.length})
                  </div>
                  <div className="overflow-x-auto">
                    <Table className="w-full text-caption min-w-[720px]">
                      <TableHeader>
                        <TableRow className="text-overline text-muted-foreground">
                          <TableHead className="text-left font-bold px-4 py-2">Drawing</TableHead>
                          <TableHead className="text-left font-bold px-4 py-2">Department</TableHead>
                          <TableHead className="text-left font-bold px-4 py-2">Revision</TableHead>
                          <TableHead className="text-left font-bold px-4 py-2">Deadline</TableHead>
                          <TableHead className="text-left font-bold px-4 py-2">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projDeliverables.length === 0 ? (
                          <TableRow><TableCell colSpan={5} className="px-4 py-10 text-center text-muted-foreground">No register rows for this project yet.</TableCell></TableRow>
                        ) : (
                          projDeliverables.map((d) => {
                            const issued = d.status === "Issued" || d.status === "Approved";
                            const overdue = !issued && d.deadline && new Date(d.deadline) < new Date();
                            return (
                              <TableRow key={d.id} className="border-t border-border">
                                <TableCell className="px-4 py-2.5">
                                  <div className="text-foreground">{d.drawingNo}</div>
                                  <div className="text-muted-foreground truncate max-w-[280px]">{d.description}</div>
                                </TableCell>
                                <TableCell className="px-4 py-2.5 text-muted-foreground">{d.department}</TableCell>
                                <TableCell className="px-4 py-2.5 text-muted-foreground tabular">{d.revision ?? "-"}</TableCell>
                                <TableCell className="px-4 py-2.5 text-muted-foreground tabular">{d.deadline ?? "-"}</TableCell>
                                <TableCell className="px-4 py-2.5">
                                  <Badge variant={issued ? "success" : overdue ? "critical" : "secondary"}>
                                    {issued ? "Issued" : overdue ? "Overdue" : d.status}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {tab === "scrum" && (
                <div className="text-caption text-muted-foreground">
                  Weekly scrum board is managed in the portal.{" "}
                  <button onClick={() => nav("/pmg-dashboard")} className="text-primary hover:underline inline-flex items-center gap-1">
                    Open Weekly Scrum <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              )}

              {tab === "www" && (
                <SimpleTable
                  rows={projWww.map((w) => [w.what, w.byWho, w.byWhen, w.status])}
                  cols={["Action", "Owner", "By when", "Status"]}
                  empty="No WWW actions for this project."
                />
              )}

              {tab === "backlog" && (
                <SimpleTable
                  rows={projRisks.map((r) => [r.riskDescription, r.owner, r.severity, r.targetDate ?? "-"])}
                  cols={["Risk", "Owner", "Severity", "Target"]}
                  empty="No backlog risks logged for this project."
                />
              )}

              {tab === "billing" && (
                <div className="text-caption text-muted-foreground">
                  Billing and collection is tracked at portal level.{" "}
                  <button onClick={() => nav("/pmg-dashboard")} className="text-primary hover:underline inline-flex items-center gap-1">
                    Open Billing &amp; Collection <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SimpleTable({ rows, cols, empty }: { rows: string[][]; cols: string[]; empty: string }) {
  return (
    <div className="rounded-card border border-border bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <Table className="w-full text-caption">
          <TableHeader>
            <TableRow className="text-overline text-muted-foreground">
              {cols.map((c) => <TableHead key={c} className="text-left font-bold px-4 py-2">{c}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow><TableCell colSpan={cols.length} className="px-4 py-10 text-center text-muted-foreground">{empty}</TableCell></TableRow>
            ) : (
              rows.map((r, i) => (
                <TableRow key={i} className="border-t border-border">
                  {r.map((cell, j) => <TableCell key={j} className="px-4 py-2.5 text-muted-foreground">{cell}</TableCell>)}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
