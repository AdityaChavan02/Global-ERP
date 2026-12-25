import { notify } from "../components/ui/notify";

/**
 * Inside the Android app a normal web download does nothing. This catches them all in one place: the file is written to
 * the app's cache and the phone's share sheet opens, where it can be saved, opened or sent. Does nothing in a browser.
 */
export function installNativeDownloads() {
  installNativeBehaviour();
  const cap = (window as any).Capacitor;
  if (!cap?.isNativePlatform?.()) return;
  const { Filesystem, Share } = cap.Plugins ?? {};

  const save = async (url: string, name: string) => {
    try {
      if (!Filesystem || !Share) throw new Error("Please update the app to download files.");
      // Read at once: the caller may revoke a blob address right after clicking.
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Could not download the file.");
      const blob = await res.blob();
      const data = await new Promise<string>((ok, fail) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(",")[1] ?? "");
        r.onerror = () => fail(new Error("Could not read the file."));
        r.readAsDataURL(blob);
      });
      const fromHeader = /filename="?([^";]+)"?/.exec(res.headers.get("content-disposition") ?? "")?.[1];
      const ext = blob.type === "application/pdf" ? ".pdf" : "";
      const file = (name || fromHeader || `document${ext}`).replace(/[\\/:*?"<>|]+/g, "-");
      const { uri } = await Filesystem.writeFile({ path: file, data, directory: "CACHE" });
      await Share.share({ title: file, files: [uri] });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (!/cancel/i.test(e instanceof Error ? e.message : String(e))) notify.error(e instanceof Error ? e.message : "Could not download the file.");
    }
  };

  const isFile = (url: string) => url.startsWith("blob:") || url.startsWith("data:") || new URL(url, location.href).pathname.startsWith("/api/");

  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute("download") && this.href) void save(this.href, this.download);
    else click.call(this);
  };
  document.addEventListener("click", (e) => {
    const a = (e.target as Element | null)?.closest?.("a[download]") as HTMLAnchorElement | null;
    if (!a?.href) return;
    e.preventDefault();
    void save(a.href, a.download);
  }, true);

  const open = window.open.bind(window);
  window.open = (url?: string | URL, target?: string, features?: string) => {
    const href = url ? String(url) : "";
    if (href && isFile(href)) { void save(href, ""); return null; }
    return open(url, target, features);
  };
}

/** Raise when the website starts needing something only a newer app has. Matches versionCode in mobile/android/app/build.gradle. */
const MIN_BUILD = 2;

export const nativePlugins = (): any => {
  const cap = (window as any).Capacitor;
  return cap?.isNativePlatform?.() ? cap.Plugins ?? {} : null;
};

/** Back button, printing and the "please update" screen inside the Android app. */
function installNativeBehaviour() {
  const plugins = nativePlugins();
  if (!plugins) return;
  const { App, ClusterDevice } = plugins;

  App?.addListener("backButton", ({ canGoBack }: { canGoBack: boolean }) => {
    // An open box or panel closes first, as people expect from a phone.
    const open = document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
    if (open) open.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    else if (canGoBack) history.back();
    else void App.exitApp();
  });

  if (ClusterDevice) {
    window.print = () => void ClusterDevice.print({});
    // Print pages are written into a new window; the app has no windows, so the written page goes to the printer.
    const open = window.open.bind(window);
    window.open = (url?: string | URL, target?: string, features?: string) => {
      if (url && String(url) !== "about:blank") return open(url, target, features);
      let html = "", sent = false;
      const print = () => { if (!sent && html) { sent = true; void ClusterDevice.print({ html }); } };
      // Pages that ask to print from their own script cannot run it here, so closing the document prints too.
      return { document: { open() {}, write(s: string) { html += s; }, close() { setTimeout(print, 300); }, title: "" }, focus() {}, print, close() {} } as unknown as Window;
    };
  }

  void App?.getInfo().then(({ build }: { build: string }) => {
    if (Number(build) >= MIN_BUILD) return;
    const cover = document.createElement("div");
    cover.setAttribute("role", "alertdialog");
    cover.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#fff;color:#111;display:grid;place-items:center;padding:24px;text-align:center;font:600 16px/1.5 system-ui";
    cover.textContent = "Please update the ClusterHR app to continue.";
    document.body.appendChild(cover);
  });
}
