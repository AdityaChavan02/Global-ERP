/**
 * Recover from a mid-session redeploy.
 *
 * The app is code-split: every route is its own hashed chunk named by the
 * `index.html` that is live when the tab loads. When a new version deploys
 * while someone has the app open, their old chunk graph points at files the
 * new deploy has deleted, so the next lazy navigation throws
 * "Failed to fetch dynamically imported module".
 *
 * Vite fires a `vite:preloadError` event for exactly this case. We reload
 * once to pick up the fresh graph, guarded by a timestamp so a genuinely
 * broken deploy cannot put the tab in a reload loop - a second failure
 * within the window is left to surface through the router error boundary.
 */
const KEY = "global-erp:chunk-reload-at";
const WINDOW_MS = 15_000;

export function installChunkReload(): void {
  if (typeof window === "undefined") return;

  const reloadOnce = () => {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(KEY) ?? 0);
    } catch {
      /* storage blocked - fall through and reload anyway, once per load */
    }
    if (Date.now() - last < WINDOW_MS) return false;
    try {
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    window.location.reload();
    return true;
  };

  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault(); // stop the unhandled rejection
    reloadOnce();
  });

  // Belt and braces: a dynamic-import rejection that did not come through
  // Vite's preload helper (e.g. a bare `import()` in app code).
  window.addEventListener("unhandledrejection", (event) => {
    const msg = String(event.reason?.message ?? event.reason ?? "");
    if (/dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(msg)) {
      event.preventDefault();
      reloadOnce();
    }
  });
}
