import { useEffect, useState } from "react";
import { request } from "../services/apiClient";

export interface OfficeShift {
  start: string; end: string; graceMinutes: number; lateCutoff: string;
  freeLatesPerMonth: number; shortLeaveFrom: string; shortLeavesPerMonth: number;
}
const FALLBACK: OfficeShift = { start: "09:30", end: "18:00", graceMinutes: 15, lateCutoff: "10:00", freeLatesPerMonth: 3, shortLeaveFrom: "15:00", shortLeavesPerMonth: 1 };
let cached: OfficeShift | null = null;

/** The office shift and the late / short-leave times as saved in Policy Configuration. */
export function useOfficeShift(): OfficeShift {
  const [shift, setShift] = useState<OfficeShift>(cached ?? FALLBACK);
  useEffect(() => {
    let alive = true;
    request<{ success: boolean } & OfficeShift>(`/attendance/office-shift`)
      .then((r) => { if (r.success) { cached = r; if (alive) setShift(r); } })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return shift;
}
