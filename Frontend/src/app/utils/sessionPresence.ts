/**
 * "Close the website and you are signed out." A tab remembers, for as long as it lives, that it is part of a session
 * (sessionStorage survives a reload but not closing the tab or the browser). A newly opened tab that finds a signed-in
 * user but no such mark asks whether another tab is still open; if none answers, the website had been closed, so the
 * session is ended before anything is shown.
 */
const MARK = "clusterhr.open";
const NAME = "clusterhr-presence";

export async function endSessionIfWebsiteWasClosed(): Promise<void> {
  try {
    const channel = "BroadcastChannel" in window ? new BroadcastChannel(NAME) : null;
    const alreadyOpen = sessionStorage.getItem(MARK) === "1";
    if (channel) channel.onmessage = (e) => { if (e.data === "anyone?" && sessionStorage.getItem(MARK) === "1") channel.postMessage("here"); };

    if (!alreadyOpen && localStorage.getItem("user")) {
      const otherTab = channel
        ? await new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => resolve(false), 700);
            const listen = (e: MessageEvent) => { if (e.data === "here") { clearTimeout(timer); resolve(true); } };
            channel.addEventListener("message", listen);
            channel.postMessage("anyone?");
          })
        : false;
      if (!otherTab) {
        await fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
        localStorage.removeItem("user");
        localStorage.removeItem("token");
      }
    }
    sessionStorage.setItem(MARK, "1");
  } catch {
    /* storage blocked: the idle timeout and the server's own limit still apply */
  }
}
