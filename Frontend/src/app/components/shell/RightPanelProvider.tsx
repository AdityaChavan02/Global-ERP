import * as React from "react";
import { useLocation } from "react-router";
import { RightPanelContext } from "./rightPanel";

/**
 * Holds the set of open right-side drawers and exposes the widest one as
 * `reservedWidth` so `AppShell` can pad the main content area. See
 * `rightPanel.ts` for the full note.
 *
 * Drawers are route-scoped, so the reservation set is tagged with the route
 * it belongs to. The moment the route changes, `reservedWidth` is derived as
 * 0 during render - before the new page paints - so a reservation a drawer
 * failed to release on unmount cannot flash the layout (narrow the main
 * area, and with the panel auto-fold, collapse the nav). A drawer that
 * reopens on the new route re-reserves in its own effect.
 */
const EMPTY: Record<string, number> = {};

export function RightPanelProvider({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [state, setState] = React.useState<{ path: string; widths: Record<string, number> }>(
    () => ({ path: pathname, widths: {} }),
  );

  // Route changed: drop every reservation now, during render, so nothing
  // downstream ever sees the previous route's drawer widths.
  if (state.path !== pathname) {
    setState({ path: pathname, widths: {} });
  }
  const widths = state.path === pathname ? state.widths : EMPTY;

  const reservedWidth = React.useMemo(() => {
    const vals = Object.values(widths);
    return vals.length ? Math.max(...vals) : 0;
  }, [widths]);

  const reserve = React.useCallback((id: string, width: number) => {
    setState((s) => {
      const base = s.path === pathname ? s.widths : {};
      if (base[id] === width) return s;
      return { path: pathname, widths: { ...base, [id]: width } };
    });
  }, [pathname]);

  const release = React.useCallback((id: string) => {
    setState((s) => {
      if (!(id in s.widths)) return s;
      const next = { ...s.widths };
      delete next[id];
      return { path: s.path, widths: next };
    });
  }, []);

  const value = React.useMemo(
    () => ({ reservedWidth, reserve, release }),
    [reservedWidth, reserve, release],
  );

  return <RightPanelContext.Provider value={value}>{children}</RightPanelContext.Provider>;
}
