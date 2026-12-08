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
 * Reservation is a no-op when pushing would leave the page too narrow: there
 * the drawer simply lies over the page.
 */

export type RightPanelCtx = {
  reservedWidth: number;
  reserve: (id: string, width: number) => void;
  release: (id: string) => void;
};

export const RightPanelContext = React.createContext<RightPanelCtx | null>(null);

/** A panel pushes the page aside only while the page still has this much room; otherwise it lies over it. */
const PAGE_MIN_PX = 380;
/** The left navigation and the gaps around the page. */
const NAV_PX = 280;
/** A drawer is never wider than this, so the page always keeps room beside it (mirrors the maxWidth the drawers set). */
export const clampPanel = (w: number) => (typeof window === "undefined" ? w : Math.min(w, Math.max(360, window.innerWidth - 720)));
const canPush = (panel: number) => typeof window !== "undefined" && window.innerWidth - NAV_PX - panel >= PAGE_MIN_PX;

export function useRightPanelReservation() {
  return React.useContext(RightPanelContext);
}

/**
 * Call from a right-side drawer. Reserves `width` while `active`, keeps it in
 * sync as `width` changes and on viewport resize, and releases on unmount.
 * Safe to use with no provider (it no-ops) - public pages render drawers
 * outside the shell.
 */
export function useReserveRightPanel(active: boolean, rawWidth: number) {
  const width = clampPanel(rawWidth);
  const ctx = React.useContext(RightPanelContext);
  const id = React.useId();

  React.useEffect(() => {
    if (!ctx) return undefined;
    if (active && canPush(width)) {
      ctx.reserve(id, width);
    } else {
      ctx.release(id);
    }
    return () => ctx.release(id);
  }, [ctx, active, width, id]);

  React.useEffect(() => {
    if (!ctx || !active) return undefined;
    const onResize = () => {
      if (canPush(width)) ctx.reserve(id, width);
      else ctx.release(id);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [ctx, active, width, id]);
}
