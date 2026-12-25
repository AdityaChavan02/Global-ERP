import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { FolderOpen, Layers, ArrowRight, AlertTriangle, CircleDashed, CalendarClock } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { formatRegisterDate } from "../../utils/dateFormat";
import { getCurrentUser } from "../../utils/auth";
import { DESIGN_DEPARTMENT_BY_DEPARTMENT_ID } from "../../constants/designDepartment";
import { Hint } from "../ui/hint";

interface DesignProject {
  projectId: string;
  projectName: string;
  drawingCount: number;
}
interface PendingItem {
  drawingId: string;
  drawingNo: string;
  description: string;
  projectId: string;
  code?: string;
  plannedDate?: string;
}
interface PendingData {
  counts: { overdue: number; noPlan: number; upcoming: number };
  overdue: PendingItem[];
  noPlan: PendingItem[];
  upcoming: PendingItem[];
}

export default function DesignProjects() {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const dept = useMemo(
    () => DESIGN_DEPARTMENT_BY_DEPARTMENT_ID[user?.department_id ?? ""] ?? null,
    [user?.department_id],
  );

  const [projects, setProjects] = useState<DesignProject[]>([]);
  const [pending, setPending] = useState<PendingData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!dept) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const q = `department=${encodeURIComponent(dept.key)}`;
        const [projRes, pendRes] = await Promise.all([
          fetch(`/api/pmg/design/projects?${q}`, { credentials: "same-origin" }).then((r) => r.json()),
          fetch(`/api/pmg/design/pending?${q}`, { credentials: "same-origin" }).then((r) => r.json()).catch(() => null),
        ]);
        if (cancelled) return;
        if (projRes.success && Array.isArray(projRes.projects)) setProjects(projRes.projects);
        if (pendRes?.success) setPending(pendRes);
      } catch (err) {
        console.warn("Error loading design projects:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dept]);

  if (!dept) {
    return (
      <PageContainer title="Projects">
        <Card className="max-w-xl">
          <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
            This account is not assigned to a design sub-department.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const pendCards = [
    { key: "overdue", label: "Revisions waiting longest", icon: AlertTriangle, tone: "text-crit bg-crit-soft border-crit/20", n: pending?.counts.overdue ?? 0, items: pending?.overdue ?? [] },
    { key: "noPlan", label: "Drawings with no revision planned", icon: CircleDashed, tone: "text-warn bg-warn-soft border-warn/20", n: pending?.counts.noPlan ?? 0, items: pending?.noPlan ?? [] },
    { key: "upcoming", label: "Next deadlines", icon: CalendarClock, tone: "text-primary bg-primary/10 border-primary/20", n: pending?.counts.upcoming ?? 0, items: pending?.upcoming ?? [] },
  ];

  return (
    <PageContainer title={`${dept.label} - Projects`}>
      <div className="space-y-5">
        {pending && (
          <div className="grid gap-4 @md:grid-cols-3">
            {pendCards.map((c) => (
              <div key={c.key} className={`rounded-card border p-4 ${c.tone}`}>
                <div className="flex items-center justify-between">
                  <span className="text-overline">{c.label}</span>
                  <c.icon className="w-4 h-4 shrink-0" />
                </div>
                <div className="text-metric mt-1">{c.n}</div>
                <ul className="mt-2 space-y-1">
                  {c.items.slice(0, 3).map((it, i) => (
                    <li key={i} className="text-caption text-foreground/80 truncate">
                      <span className="font-mono">{it.drawingNo}</span>
                      {it.code ? ` · ${it.code}` : ""}
                      {it.plannedDate ? ` · ${formatRegisterDate(it.plannedDate)}` : ""}
                    </li>
                  ))}
                  {c.n > 3 && <li className="text-caption text-muted-foreground">+{c.n - 3} more</li>}
                  {c.n === 0 && <li className="text-caption text-muted-foreground">All caught up. Nothing pending.</li>}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end"><Hint>Projects your sub-department is assigned to. Open one to see its Drawing Register.</Hint></div>

        {loading ? (
          <div className="text-body text-muted-foreground py-10 text-center">Loading projects...</div>
        ) : projects.length === 0 ? (
          <Card className="max-w-xl">
            <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
              {dept.label} is not assigned to any project yet. Ask PMG to add {dept.label} to a project's scope.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
            {projects.map((p) => (
              <button
                key={p.projectId}
                type="button"
                onClick={() => navigate(`/design/register/${encodeURIComponent(p.projectId)}`)}
                className="text-left bg-card border border-border rounded-card p-5 transition-base hover:border-primary/40 hover:shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-9 h-9 rounded-field bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <FolderOpen className="w-4.5 h-4.5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-primary transition-fast" />
                </div>
                <div className="mt-4 space-y-1">
                  <div className="text-section text-foreground leading-snug">{p.projectName}</div>
                  <div className="text-caption font-mono text-muted-foreground">{p.projectId}</div>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <Badge variant="secondary">
                    <Layers className="w-3 h-3" /> {p.drawingCount} drawing{p.drawingCount === 1 ? "" : "s"}
                  </Badge>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
