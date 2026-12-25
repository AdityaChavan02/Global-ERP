/**
 * An installed app or a tab left open keeps running the old version. When the person comes back to it, compare the
 * start page's script name with the one running, and offer to reload if it has changed.
 */
export function watchForNewVersion() {
  const script = (html: string) => html.match(/\/assets\/index-[\w-]+\.js/)?.[0];
  const running = script(document.documentElement.innerHTML);
  if (!running) return; // development server
  let asked = false, last = 0;
  const check = async () => {
    if (asked || document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
    last = Date.now();
    try {
      const latest = script(await (await fetch("/", { cache: "no-store" })).text());
      if (!latest || latest === running) return;
      asked = true;
      const bar = document.createElement("button");
      bar.type = "button";
      bar.textContent = "A new version is ready. Tap to update.";
      bar.className = "fixed left-1/2 top-3 z-[9999] -translate-x-1/2 rounded-full bg-primary px-4 py-2 text-caption font-medium text-primary-foreground shadow-lg";
      bar.onclick = () => location.reload();
      document.body.appendChild(bar);
    } catch { /* offline: try again later */ }
  };
  document.addEventListener("visibilitychange", () => void check());
  window.setInterval(() => void check(), 5 * 60_000);
}
