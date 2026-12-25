import { Suspense, useEffect, useRef, useState } from "react";
import { ACCESS_CHANGED, getCurrentUser, refreshAccess } from "../../utils/auth";
import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import TopNavbar from "./TopNavbar";
import AreaGate from "./AreaGate";
import Loader from "../ui/loader";

import LeftSidebar from "./LeftSidebar";
import MobileNav from "./MobileNav";
import MobileHeader from "./mobile/MobileHeader";
import { useSwipeBack } from "./mobile/useSwipeBack";
import { useMobileTables } from "./mobile/useMobileTables";
import { useIsMobile } from "../ui/use-mobile";
import NotificationToaster from "./NotificationToaster";
import IdleTimeoutProvider from "./IdleTimeoutProvider";
import { RightPanelProvider } from "./RightPanelProvider";
import { useRightPanelReservation } from "./rightPanel";
import { useAccountThemeSync } from "../../../theme/useAccountThemeSync";
import { EmployeeProfileDrawer } from "../hr/EmployeeProfileDrawer";
import { WhatsNewDialog } from "./WhatsNewDialog";

const PANEL_KEY = "global-erp.shell.panelOpen";

export default function AppShell() {
  // Nothing inside is drawn for someone who is not signed in.
  if (!getCurrentUser()) return <Navigate to="/" replace />;
  return (
    <RightPanelProvider>
      <AppShellInner />
    </RightPanelProvider>
  );
}

function AppShellInner() {
  // Pull this person's areas from the server so the menu matches what they may open.
  const [accessTick, setAccessTick] = useState(0);
  const location = useLocation();
  // Asked again when the app is opened or brought back to the front, so a permission given meanwhile shows up.
  useEffect(() => {
    const redraw = () => setAccessTick((t) => t + 1);
    const ask = () => { if (!document.hidden) void refreshAccess(); };
    window.addEventListener(ACCESS_CHANGED, redraw);
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      window.removeEventListener(ACCESS_CHANGED, redraw);
      document.removeEventListener("visibilitychange", ask);
    };
  }, []);
  const [searchParams, setSearchParams] = useSearchParams();
  const rightPanel = useRightPanelReservation();
  useAccountThemeSync();
  const phone = useIsMobile();
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  useSwipeBack(phone);
  useMobileTables(page, phone, location.pathname);

  const [userPanelOpen, setUserPanelOpen] = useState(() => {
    try { return localStorage.getItem(PANEL_KEY) !== "0"; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem(PANEL_KEY, userPanelOpen ? "1" : "0"); } catch { /* private mode */ }
  }, [userPanelOpen]);

  // Settings is a focus view - collapse the nav panel when navigating into
  // it so the wide two-column settings layout has room. Re-opening is a
  // manual toggle. This is a route-transition side effect, not state sync.
  const onSettings = location.pathname.startsWith("/settings");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (onSettings) setUserPanelOpen(false);
  }, [onSettings]);

  // A right-side drawer reserves its width here; give it that much room plus
  // the frame gutter so the route container reflows beside it instead of
  // being covered - the same push the Copilot panel does. Overlay (0) when
  // the Copilot panel is open so the two never fight for the same edge.
  //
  // Ignore any right-panel reservation for a short window after every route
  // change: drawers are route-scoped, so on a fresh page nothing is open
  // yet, and the previous page's drawer needs a beat to run its release
  // effect on unmount. Holding the guard past the drawer close animation
  // (rather than a single render) means a reservation that failed to
  // release can never leave a gap on the new page. A drawer that is
  // genuinely open on the new route re-reserves inside this window and
  // starts pushing when it lifts. (RightPanelProvider also clears on route
  // change; this is the belt to that braces.)
  const [settledPath, setSettledPath] = useState(location.pathname);
  useEffect(() => {
    const t = setTimeout(() => setSettledPath(location.pathname), 340);
    return () => clearTimeout(t);
  }, [location.pathname]);
  const routeSettled = settledPath === location.pathname;

  const rightDrawerPushing =
    !phone && routeSettled && !!rightPanel && rightPanel.reservedWidth > 0;
  const reserved = rightDrawerPushing
    ? `calc(${rightPanel!.reservedWidth}px + var(--shell-gap, 2px) + 2px)`
    : 0;

  // The left nav panel follows the user's own choice; a drawer no longer
  // folds it (the reservation already narrows the centre area).
  // Chat is one conversation: it has no side panel and takes the whole width.
  // A right drawer folds the nav panel to give the page room, and it comes back when the drawer closes. The person's
  // own choice (userPanelOpen) is never touched by that: closing the panel by hand keeps it closed; opening it while a
  // drawer is up keeps it open until the drawer goes.
  const [openedOverDrawer, setOpenedOverDrawer] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!rightDrawerPushing) setOpenedOverDrawer(false);
  }, [rightDrawerPushing]);
  const panelOpen = userPanelOpen && location.pathname !== "/chat" && (!rightDrawerPushing || openedOverDrawer);
  const togglePanel = () => {
    if (rightDrawerPushing && !panelOpen && userPanelOpen) setOpenedOverDrawer(true);
    else if (rightDrawerPushing && panelOpen) { setOpenedOverDrawer(false); setUserPanelOpen(false); }
    else setUserPanelOpen((v) => !v);
  };
  const openPanel = () => { setUserPanelOpen(true); if (rightDrawerPushing) setOpenedOverDrawer(true); };

  return (
    <div className="m-app h-[100dvh] w-full flex flex-col overflow-hidden bg-background">
      {/* Full-width top bar, above everything. */}
      {phone ? <MobileHeader /> : <TopNavbar />}

      {/* Below the navbar: an inset frame. Every surface - the rail, the
          nav panel, the main container, the Copilot panel - is its own
          rounded card, separated by the --shell-gap gutter. */}
      <div className="app-canvas flex-1 min-h-0 flex overflow-hidden bg-background" style={{ padding: "var(--shell-gap, 2px)" }}>
        {!phone && <div className="flex h-full shrink-0">
          <LeftSidebar
            panelOpen={panelOpen}
            onTogglePanel={togglePanel}
            onOpenPanel={openPanel}
          />
        </div>}

        <main
          className="flex-1 min-w-0 min-h-0 flex overflow-hidden transition-[padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ paddingRight: reserved }}
        >
          {/* One loading boundary for the whole page area, outside the keyed page: moving between screens keeps the
              old screen up until the new one is ready, instead of blanking to a spinner. Only the route (not an access
              refresh) remounts the page, so a refresh in the background never resets what the person is looking at. */}
          <Suspense fallback={<Loader className="h-full min-w-0 flex-1" />}>
            <div
              key={location.pathname}
              ref={setPage}
              className="m-page route-enter @container h-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden scroll-thin bg-card border border-border rounded-md"
            >
              <AreaGate><Outlet /></AreaGate>
            </div>
          </Suspense>
        </main>
      </div>

      {phone && <div className="m-bar-space shrink-0" />}

      {phone && <MobileNav />}
      <NotificationToaster />
      <IdleTimeoutProvider />
      <WhatsNewDialog />

      {searchParams.get("empProfile") && (
        <EmployeeProfileDrawer
          empNo={searchParams.get("empProfile")}
          fullHeightFromLeft={/^\/hrms(\/employees)?\/?$/.test(window.location.pathname)}
          onClose={() => {
            const sp = new URLSearchParams(searchParams);
            sp.delete("empProfile");
            setSearchParams(sp, { replace: true });
          }}
        />
      )}
    </div>
  );
}
