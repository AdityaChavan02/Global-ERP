import React from "react";
import { startLanguage } from "./app/i18n/engine";
import { createRoot } from "react-dom/client";
import { watchForNewVersion } from "./app/utils/newVersion";
import { ConfirmHost } from "./app/components/ui/confirm-dialog";
import App from "./app/App.tsx";
import { installNativeDownloads } from "./app/utils/nativeShell";
import { watchNativePush } from "./app/utils/push";
import { ThemeProvider } from "./theme/theme-provider.tsx";
import { applySavedTheme } from "./theme/themes.ts";
import { installChunkReload } from "./app/lib/chunkReload.ts";
import "./styles/index.css";
import { loadCompanyName } from "./app/lib/docTemplates/companyInfo";
import { confirmSession, endSessionIfWebsiteWasClosed } from "./app/utils/sessionPresence";

applySavedTheme();
installNativeDownloads();
watchNativePush();
void loadCompanyName("");
installChunkReload();

/** Last-resort boundary. The router has its own friendlier error element for
 *  route-level failures (see routes.tsx); this only catches a crash outside
 *  the router - the theme provider, a bad top-level import, etc. */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: unknown }
> {
  state = { hasError: false, error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, error };
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          fontFamily: "'Montserrat', system-ui, sans-serif",
          background: "#fbfbfd",
          color: "#1a1c2b",
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
            Something went wrong
          </div>
          <p style={{ fontSize: 13, color: "#5b6172", margin: "0 0 16px" }}>
            The page hit an error it could not recover from. Reloading usually
            clears it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              height: 34,
              padding: "0 16px",
              borderRadius: 8,
              border: "none",
              background: "#2b2f86",
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}

// One address for everyone: passkeys only work on the address they were made on, so the spare Firebase addresses
// send people to the main one (set at build time as VITE_MAIN_HOST).
const mainHost = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_MAIN_HOST;
if (mainHost && /\.(web\.app|firebaseapp\.com)$/.test(window.location.hostname) && !window.location.hostname.includes("--")) {
  window.location.replace(`https://${mainHost}${window.location.pathname}${window.location.search}`);
}

// Settle first whether the website had been closed, so nothing signed-in is shown if it had.
void endSessionIfWebsiteWasClosed().then(confirmSession).finally(() => {
  startLanguage();
  createRoot(document.getElementById("root")!).render(
    <RootErrorBoundary>
      <ThemeProvider defaultTheme="light" storageKey="global-erp-ui-theme">
        <App />
        <ConfirmHost />
      </ThemeProvider>
    </RootErrorBoundary>,
  );
});

// Installable app and notifications: the service worker never caches /api.
watchForNewVersion();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => undefined); });
}
