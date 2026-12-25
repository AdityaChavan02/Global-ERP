/**
 * Notifications on this phone or computer. Browsers allow them only on https addresses (and localhost), and on iPhone
 * only after the site is added to the Home Screen.
 */
import { nativePlugins } from "./nativeShell";

export type PushState = "on" | "off" | "blocked" | "unavailable";

const supported = () => typeof window !== "undefined" && window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function registration() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

const send = (path: string, body: unknown) =>
  fetch(`/api/push/${path}`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });

// Inside the Android app notifications come through Firebase, not the browser.
const native = () => nativePlugins()?.PushNotifications;
const TOKEN = "fcm-token";

async function nativeToken(P: any): Promise<string> {
  const handles: any[] = [];
  try {
    return await new Promise<string>((ok, fail) => {
      void (async () => {
        handles.push(await P.addListener("registration", (t: { value: string }) => ok(t.value)));
        handles.push(await P.addListener("registrationError", () => fail(new Error("This phone could not be registered for notifications."))));
        await P.register();
      })().catch(fail);
      setTimeout(() => fail(new Error("This phone could not be registered for notifications. Check the internet and try again.")), 20_000);
    });
  } finally {
    handles.forEach((h) => void h?.remove?.());
  }
}

/** Tapping a notification opens the notification list. */
export function watchNativePush() {
  void native()?.addListener("pushNotificationActionPerformed", () => location.assign("/inbox"));
}

export async function pushState(): Promise<PushState> {
  const P = native();
  if (P) {
    const { receive } = await P.checkPermissions();
    if (receive === "denied") return "blocked";
    return receive === "granted" && localStorage.getItem(TOKEN) ? "on" : "off";
  }
  if (!supported()) return "unavailable";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

/** Must be called from a tap: browsers only show the permission question then. */
export async function enablePush(): Promise<PushState> {
  const P = native();
  if (P) {
    const { receive } = await P.requestPermissions();
    if (receive !== "granted") return receive === "denied" ? "blocked" : "off";
    const token = await nativeToken(P);
    const res = await send("subscribe", { endpoint: `fcm:${token}` });
    if (!res.ok) throw new Error("We couldn't switch notifications on for this device just now. Please try again.");
    localStorage.setItem(TOKEN, token);
    return "on";
  }
  if (!supported()) return "unavailable";
  if ((await Notification.requestPermission()) !== "granted") return Notification.permission === "denied" ? "blocked" : "off";
  const reg = await registration();
  const { key } = await (await fetch("/api/push/key", { credentials: "same-origin" })).json();
  const raw = atob(String(key).replace(/-/g, "+").replace(/_/g, "/"));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
  const res = await send("subscribe", { endpoint: sub.endpoint });
  if (!res.ok) { await sub.unsubscribe(); throw new Error("We couldn't switch notifications on for this device just now. Please try again."); }
  return "on";
}

/** Called on sign-out, so the next person using the device does not get the previous person's notifications. */
export async function disablePush(): Promise<void> {
  try {
    if (native()) {
      const token = localStorage.getItem(TOKEN);
      if (token) await send("unsubscribe", { endpoint: `fcm:${token}` });
      localStorage.removeItem(TOKEN);
      return;
    }
    if (!supported()) return;
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (!sub) return;
    await send("unsubscribe", { endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch { /* signing out must always work */ }
}
