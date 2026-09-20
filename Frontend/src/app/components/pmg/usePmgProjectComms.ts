import { useEffect, useState } from "react";

/**
 * The HOD weekly status / plan rows and the delivery-head remark for one
 * project. These are written from the department dashboards (per-department
 * "Weekly Status & Planning Update" box) and the Delivery Head dashboard,
 * but until now were only ever read back by the weekly PPT export - no
 * war-room screen showed them. This hook feeds the panel that does.
 */

export interface HodWeeklyUpdate {
  id: string;
  projectId: string;
  department: string;
  weekIdentifier: string;
  currentStatus: string;
  upcomingPlan: string;
  updatedAt: string;
}

export interface DeliveryHeadRemark {
  id: string;
  projectId: string;
  weekIdentifier: string;
  remark: string;
  updatedAt: string;
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function usePmgProjectComms(projectId: string | undefined) {
  const [updates, setUpdates] = useState<HodWeeklyUpdate[]>([]);
  const [remarks, setRemarks] = useState<DeliveryHeadRemark[]>([]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    const q = `projectId=${encodeURIComponent(projectId)}`;
    Promise.all([
      getJson(`/api/pmg/weekly-updates?${q}`),
      getJson(`/api/pmg/delivery-remarks?${q}`),
    ]).then(([wu, dr]) => {
      if (cancelled) return;
      if (wu?.success && Array.isArray(wu.updates)) setUpdates(wu.updates as HodWeeklyUpdate[]);
      if (dr?.success && Array.isArray(dr.remarks)) setRemarks(dr.remarks as DeliveryHeadRemark[]);
    });
    return () => { cancelled = true; };
  }, [projectId]);

  // The department dashboards each label the week their own way, so group by
  // the raw weekIdentifier and surface the most recently touched group.
  const scopedUpdates = projectId ? updates.filter((u) => u.projectId === projectId) : [];
  const scopedRemarks = projectId ? remarks.filter((r) => r.projectId === projectId) : [];
  const latestWeek = [...scopedUpdates, ...scopedRemarks]
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0]?.weekIdentifier ?? null;

  const weekUpdates = latestWeek ? scopedUpdates.filter((u) => u.weekIdentifier === latestWeek) : [];
  const weekRemark = latestWeek ? scopedRemarks.find((r) => r.weekIdentifier === latestWeek) ?? null : null;

  return { updates, remarks, latestWeek, weekUpdates, weekRemark };
}
