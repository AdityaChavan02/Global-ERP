import { useMemo, useState } from "react";
import { Plus, Search, FolderKanban, Activity, AlertTriangle } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Label } from "../ui/label";
import { notify } from "../ui/notify";
import { usePmgData, PmgBoardRow } from "./usePmgData";
import PmgProjectDrawer from "./PmgProjectDrawer";

type HealthFilter = "all" | "delayed" | "risk" | "ok";

export default function PmgProjectsView() {
  const { board, deliverables, loading, reload } = usePmgData();
  const [search, setSearch] = useState("");
  const [health, setHealth] = useState<HealthFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const delivCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const d of deliverables) m[d.projectId] = (m[d.projectId] ?? 0) + 1;
    return m;
  }, [deliverables]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return board.filter((r) => {
      if (health !== "all" && r.health !== health) return false;
      if (q && !`${r.projectId} ${r.projectName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [board, search, health]);

  return (
    <PageContainer title="Projects">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects"
              className="pl-9"
            />
          </div>
          <Select value={health} onValueChange={(v) => setHealth(v as HealthFilter)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All health</SelectItem>
              <SelectItem value="delayed">Delayed</SelectItem>
              <SelectItem value="risk">At risk</SelectItem>
              <SelectItem value="ok">On track</SelectItem>
            </SelectContent>
          </Select>
          <span className="flex-1" />
          <Button size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="w-4 h-4" /> New project
          </Button>
        </div>

        {loading ? (
          <div className="text-body text-muted-foreground py-12 text-center">Loading projects.</div>
        ) : shown.length === 0 ? (
          <div className="text-body text-muted-foreground py-12 text-center">No projects match.</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {shown.map((r) => (
              <ProjectCard
                key={r.projectId}
                row={r}
                deliverables={delivCount[r.projectId] ?? 0}
                onOpen={() => setOpenId(r.projectId)}
              />
            ))}
          </div>
        )}
      </div>

      <PmgProjectDrawer projectId={openId} onClose={() => setOpenId(null)} />
      <NewProjectDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onCreated={reload}
        nextCode={String(Math.max(1000, ...board.map((r) => parseInt(r.projectId, 10)).filter((n) => !Number.isNaN(n))) + 1)}
      />
    </PageContainer>
  );
}

// Distinct, on-theme colour per design discipline for the progress bars.
const DISCIPLINE_BAR: Record<string, string> = {
  Architecture: "bg-chart-2",
  Structural: "bg-chart-1",
  Mechanical: "bg-chart-3",
  Electrical: "bg-chart-4",
  "PHE&FF": "bg-chart-5",
};

function HealthDot({ health }: { health: PmgBoardRow["health"] }) {
  const map = {
    delayed: { c: "bg-crit text-crit", t: "Delayed" },
    risk: { c: "bg-warn text-warn", t: "At risk" },
    ok: { c: "bg-good text-good", t: "On track" },
  } as const;
  const m = map[health] ?? map.ok;
  return (
    <span className={`inline-flex items-center gap-1 text-overline font-semibold ${m.c.split(" ")[1]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.c.split(" ")[0]}`} /> {m.t}
    </span>
  );
}

function ProjectCard({
  row,
  deliverables,
  onOpen,
}: {
  row: PmgBoardRow;
  deliverables: number;
  onOpen: () => void;
}) {
  const inScope = row.disciplines.filter((d) => d.inScope);

  return (
    <div className="rounded-card border border-border bg-card overflow-hidden flex flex-col">
      <button onClick={onOpen} className="text-left px-4 pt-3.5 pb-3 hover:bg-muted/30 transition-colors">
        <div className="flex items-center gap-2">
          <FolderKanban className="w-4 h-4 text-primary shrink-0" />
          <span className="font-mono text-caption text-primary bg-primary/10 rounded-field px-1.5 py-0.5">{row.projectId}</span>
          <span className="text-section text-foreground truncate">{row.projectName}</span>
          <span className="flex-1" />
          <HealthDot health={row.health} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 mt-2 text-caption text-muted-foreground">
          <span><span className="text-foreground font-semibold tabular">{row.issuedTotal}</span> / {row.plannedTotal} issued</span>
          <span><span className="text-foreground font-semibold tabular">{row.pct}%</span> complete</span>
          <span className={row.overdueTotal > 0 ? "text-crit font-semibold" : ""}>{row.overdueTotal} overdue</span>
          <span>{deliverables} register rows</span>
        </div>
      </button>

      {/* per-department progress: horizontal bar chart, table layout */}
      <div className="px-4 pb-3">
        <table className="w-full text-caption">
          <tbody>
            {inScope.map((d) => (
              <tr key={d.key}>
                <td className="py-1 pr-3 text-muted-foreground whitespace-nowrap w-[92px]">{d.label}</td>
                <td className="py-1 w-full">
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full ${DISCIPLINE_BAR[d.key] ?? "bg-primary"}`}
                      style={{ width: `${Math.round((d.issued / Math.max(1, d.planned)) * 100)}%` }}
                    />
                  </div>
                </td>
                <td className={`py-1 pl-3 text-right tabular whitespace-nowrap w-[56px] ${d.overdue > 0 ? "text-crit font-semibold" : "text-foreground"}`}>
                  {d.issued}/{d.planned}
                </td>
              </tr>
            ))}
            {inScope.length === 0 && (
              <tr><td className="py-2 text-muted-foreground">No departments in scope.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* bottom row: latest activity + current blocker. Both text slots are
          held at two lines tall so this footer is the same height on every
          card in the grid. */}
      <div className="grid grid-cols-2 border-t border-border mt-auto">
        <div className="px-4 py-3 border-r border-border">
          <div className="flex items-center gap-1.5 text-overline text-muted-foreground">
            <Activity className="w-3 h-3" /> Latest activity
          </div>
          <div className="text-caption text-foreground mt-1 line-clamp-2 min-h-[2.4em]">
            {row.latestActivity ?? "No recent activity"}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-overline text-muted-foreground">
            <AlertTriangle className="w-3 h-3" /> Current blocker
          </div>
          <div className={`text-caption mt-1 line-clamp-2 min-h-[2.4em] ${row.blocker ? "text-crit" : "text-muted-foreground"}`}>
            {row.blocker ?? "None"}
          </div>
        </div>
      </div>
    </div>
  );
}

const SCOPE_DEPTS = ["Architecture", "Structural", "Mechanical", "Electrical", "PHE&FF"] as const;

function NewProjectDialog({
  open,
  onOpenChange,
  onCreated,
  nextCode,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: () => void;
  nextCode: string;
}) {
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Record<string, boolean>>(() => Object.fromEntries(SCOPE_DEPTS.map((d) => [d, true])));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      notify.error("Project name is required.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/pmg/projects", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: name.trim(),
          scope: {
            Architecture: scope.Architecture,
            Structural: scope.Structural,
            Mechanical: { enabled: scope.Mechanical, bands: [] },
            Electrical: scope.Electrical,
            "PHE&FF": scope["PHE&FF"],
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        notify.success(`Project ${data.project?.projectId ?? ""} created.`);
        setName("");
        setScope(Object.fromEntries(SCOPE_DEPTS.map((d) => [d, true])));
        onOpenChange(false);
        onCreated();
      } else {
        notify.error(data.error || "Could not create the project.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent centered className="max-w-md">
        <DialogHeader><DialogTitle>New project</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Project name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. CEAT Nagpur" autoFocus />
          </div>
          <div className="rounded-field bg-muted/60 border border-border px-3 py-2 text-caption text-muted-foreground">
            Project code is assigned automatically - this project will be <span className="font-mono font-semibold text-foreground">{nextCode}</span>.
          </div>
          <div className="space-y-1.5">
            <Label>Scope of application</Label>
            <p className="text-caption text-muted-foreground">Which design departments this project covers. You can change this later from the project drawer.</p>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {SCOPE_DEPTS.map((d) => (
                <label key={d} className="flex items-center gap-2 text-caption text-foreground">
                  <input type="checkbox" checked={scope[d]} onChange={(e) => setScope((s) => ({ ...s, [d]: e.target.checked }))} />
                  {d === "PHE&FF" ? "PHE & FF" : d}
                </label>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !name.trim()}>{busy ? "Creating..." : "Create project"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
