import { useMemo } from "react";
import { getCurrentUser, hasArea, type AreaKey } from "../../../utils/auth";
import { STEPS } from "./ExitUi";

const AREA: Record<string, AreaKey> = { settlement: "exit_settlement", noDues: "exit_nodues" };

/** The steps this person works on: HR sees the case, finance sees its settlement and no-dues parts. */
export function useExitSteps() {
  return useMemo(() => {
    const user = getCurrentUser();
    return STEPS.filter((s) => hasArea(user, AREA[s.slice] ?? "separation"));
  }, []);
}
