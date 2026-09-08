import * as React from "react";
import { RightPanelContext } from "./rightPanel";

/**
 * Holds the set of open right-side drawers and exposes the widest one as
 * `reservedWidth` so `AppShell` can pad the main content area. See
 * `rightPanel.ts` for the full note.
 */
export function RightPanelProvider({ children }: { children: React.ReactNode }) {
  const widths = React.useRef<Map<string, number>>(new Map());
  const [reservedWidth, setReservedWidth] = React.useState(0);

  const recompute = React.useCallback(() => {
    let max = 0;
    for (const w of widths.current.values()) if (w > max) max = w;
    setReservedWidth(max);
  }, []);

  const reserve = React.useCallback((id: string, width: number) => {
    if (widths.current.get(id) === width) return;
    widths.current.set(id, width);
    recompute();
  }, [recompute]);

  const release = React.useCallback((id: string) => {
    if (widths.current.delete(id)) recompute();
  }, [recompute]);

  const value = React.useMemo(
    () => ({ reservedWidth, reserve, release }),
    [reservedWidth, reserve, release],
  );

  return <RightPanelContext.Provider value={value}>{children}</RightPanelContext.Provider>;
}
