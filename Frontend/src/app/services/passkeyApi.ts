import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { request } from "./apiClient";
import type { LoginResponse } from "./authApi";

/** Passkeys: confirm with the device's own fingerprint, face or screen lock. */
export const passkeysWork = () => browserSupportsWebAuthn();

const post = <T,>(url: string, body?: unknown) => request<T>(url, { method: "POST", body: JSON.stringify(body ?? {}) });

/** The browser's own wording for a closed or timed-out prompt is unreadable. */
const plain = (e: unknown) =>
  e instanceof Error && /NotAllowedError|AbortError|timed out|not allowed/i.test(`${e.name} ${e.message}`)
    ? new Error("Nothing was confirmed. Try again.")
    : e;

export async function passkeySignIn(ticket: string, options: unknown): Promise<LoginResponse> {
  try {
    const response = await startAuthentication({ optionsJSON: options as never });
    return await post<LoginResponse>("/passkey/sign-in", { ticket, response });
  } catch (e) {
    throw plain(e);
  }
}

/** Not now: sign in without setting up a passkey. */
export const passkeySkip = (setupToken: string) => post<LoginResponse>("/passkey/skip", { setupToken });

export async function passkeySetup(ticket: string): Promise<LoginResponse> {
  try {
    const { options } = await post<{ options: never }>("/passkey/setup-options", { ticket });
    const response = await startRegistration({ optionsJSON: options });
    return await post<LoginResponse>("/passkey/setup", { ticket, response });
  } catch (e) {
    throw plain(e);
  }
}

export async function passkeyAddDevice(): Promise<void> {
  try {
    const { options } = await post<{ options: never }>("/passkey/add-options");
    const response = await startRegistration({ optionsJSON: options });
    await post("/passkey/add", { response });
  } catch (e) {
    throw plain(e);
  }
}
