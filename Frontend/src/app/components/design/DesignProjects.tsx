import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { FolderOpen, Layers, ArrowRight } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { getCurrentUser } from "../../utils/auth";
import { DESIGN_DEPARTMENT_BY_DEPARTMENT_ID } from "../../constants/designDepartment";

interface DesignProject {
  projectId: string;
  projectName: string;
  drawingCount: number;
}

export default function DesignProjects() {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const dept = useMemo(
    () => DESIGN_DEPARTMENT_BY_DEPARTMENT_ID[user?.department_id ?? ""] ?? null,
    [user?.department_id],
  );

  const [projects, setProjects] = useState<DesignProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!dept) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/pmg/design/projects?department=${encodeURIComponent(dept.key)}`,
          { credentials: "same-origin" },
        );
        const data = await res.json();
        if (!cancelled && data.success && Array.isArray(data.projects)) {
          setProjects(data.projects);
        }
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

  return (
    <PageContainer title={`${dept.label} — Projects`}>
      <div className="space-y-4">
        <p className="text-caption text-muted-foreground">
          Projects your sub-department has drawings on. Open one to see its Drawing Register.
        </p>

        {loading ? (
          <div className="text-body text-muted-foreground py-10 text-center">Loading projects…</div>
        ) : projects.length === 0 ? (
          <Card className="max-w-xl">
            <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
              No projects with {dept.label} drawings yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
