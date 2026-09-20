import { useEffect, useState } from "react";

/**
 * Dashboard KPI helper: how many QA/QC inspections are unresolved (failed or
 * conditional) and how many materials are live in the procurement pipeline
 * (ordered or in transit) for one design department, RLS-scoped to the caller.
 */
export function useDesignQaCounts(department: string) {
  const [counts, setCounts] = useState({ pendingInspections: 0, pipelineMaterials: 0 });

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch(`/api/pmg/design/inspections?department=${encodeURIComponent(department)}`, { credentials: "same-origin" })
        .then((r) => r.json())
        .catch(() => null),
      fetch(`/api/pmg/design/materials?department=${encodeURIComponent(department)}`, { credentials: "same-origin" })
        .then((r) => r.json())
        .catch(() => null),
    ]).then(([ins, mat]) => {
      if (!alive) return;
      const pendingInspections = Array.isArray(ins?.inspections)
        ? ins.inspections.filter((i: { result: string }) => i.result === "Fail" || i.result === "Conditional").length
        : 0;
      const pipelineMaterials = Array.isArray(mat?.materials)
        ? mat.materials.filter((m: { status: string }) => m.status === "Ordered" || m.status === "In Transit").length
        : 0;
      setCounts({ pendingInspections, pipelineMaterials });
    });
    return () => {
      alive = false;
    };
  }, [department]);

  return counts;
}
