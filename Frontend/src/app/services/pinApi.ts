import { request } from "./apiClient";
import type { LoginResponse } from "./authApi";

/** The browser keeps a random token for each login whose PIN works here. It is useless without the PIN. */
const KEY = "clusterhr:pin-devices";
const tokens = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.slice(0, 5) : []; } catch { return []; }
};
const keep = (device?: string | null) => {
  if (!device) return;
  try { localStorage.setItem(KEY, JSON.stringify([device, ...tokens().filter((t) => t !== device)].slice(0, 5))); } catch { /* private mode */ }
};
export const hasPinHere = () => tokens().length > 0;

export const pinSignIn = (identifier: string, pin: string) =>
  request<LoginResponse>("/pin/sign-in", { method: "POST", body: JSON.stringify({ identifier, pin, device: tokens() }) });

export const pinWithCode = async (identifier: string, code: string, pin: string) => {
  const r = await request<{ device: string }>("/pin/with-code", { method: "POST", body: JSON.stringify({ identifier, code, pin }) });
  keep(r.device);
};

export const pinStatus = () => request<{ set: boolean }>("/pin/status");
export const pinSet = async (pin: string, currentPassword: string) => {
  const r = await request<{ device: string }>("/pin/set", { method: "POST", body: JSON.stringify({ pin, currentPassword }) });
  keep(r.device);
};
export const pinRemove = async () => {
  await request("/pin", { method: "DELETE" });
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
};

/** After a full sign-in: if this person has a PIN, let it work on this device next time. Never blocks signing in. */
export const rememberDeviceForPin = async () => {
  try {
    if (!(await pinStatus()).set) return;
    const r = await request<{ device?: string }>("/pin/this-device", { method: "POST" });
    keep(r.device);
  } catch { /* the PIN simply is not offered here yet */ }
};
