import * as React from "react";

/**
 * Tracks right-side drawers so the main content area can make room for them
 * instead of being covered - the same "push the content left" behaviour the
 * Copilot panel already has.
 *
 * A drawer (the shared `DialogContent` drawer mode, `ResizableDrawer`) calls
 * `reserve(id, width)` while it is open and on every resize, and `release(id)`
 * on unmount (via `useReserveRightPanel`). `AppShell` reads `reservedWidth`
 * and pads `<main>` on the right by that much plus the 2px frame gutter, with
 * a transition, so the route container reflows to the narrower width and the
 * drawer sits beside it.
 *
 * Reservation is a no-op below `RIGHT_PANEL_PUSH_MIN_VW`: on a narrow viewport
 * a full-height drawer is close to full width, so it stays an overlay there.
 */

export type RightPanelCtx = {
  reservedWidth: number;
  reserve: (id: string, width: number) => void;
  release: (id: string) => void;
};

export const RightPanelContext = React.createContext<RightPanelCtx | null>(null);

/** px below which drawers overlay instead of pushing content. */
export const RIGHT_PANEL_PUSH_MIN_VW = 1024;

export function useRightPanelReservation() {
  return React.useContext(RightPanelContext);
}

/**
 * Call from a right-side drawer. Reserves `width` while `active`, keeps it in
 * sync as `width` changes and on viewport resize, and releases on unmount.
 * Safe to use with no provider (it no-ops) - public pages render drawers
 * outside the shell.
 */
export function useReserveRightPanel(active: boolean, width: number) {
  const ctx = React.useContext(RightPanelContext);
  const id = React.useId();

  React.useEffect(() => {
    if (!ctx) return undefined;
    const wide = typeof window !== "undefined" && window.innerWidth >= RIGHT_PANEL_PUSH_MIN_VW;
    if (active && wide) {
      ctx.reserve(id, width);
    } else {
      ctx.release(id);
    }
    return () => ctx.release(id);
  }, [ctx, active, width, id]);

  React.useEffect(() => {
    if (!ctx || !active) return undefined;
    const onResize = () => {
      if (window.innerWidth >= RIGHT_PANEL_PUSH_MIN_VW) ctx.reserve(id, width);
      else ctx.release(id);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [ctx, active, width, id]);
}
