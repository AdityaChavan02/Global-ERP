import crypto from "crypto";
import prisma from "../prisma/client";

/**
 * Phone and browser notifications (Web Push, RFC 8030 with VAPID, RFC 8292), with no third-party library.
 *
 * No message content is sent to the browser maker's push service: the push is empty, and the phone then reads the
 * notification from this server under the person's own sign-in. The push service learns only that something arrived.
 * Browsers allow this only on https addresses (and http://localhost).
 */

// The signing key is derived from a server secret, so there is no extra key file to store or leak.
function vapid() {
    const secret = process.env.PUSH_KEY || process.env.JWT_SECRET;
    if (!secret) throw new Error("PUSH_KEY or JWT_SECRET must be set");
    const d = crypto.createHash("sha256").update("web-push|" + secret).digest();
    const ecdh = crypto.createECDH("prime256v1");
    ecdh.setPrivateKey(d);
    const pub = ecdh.getPublicKey(); // 65 bytes: 0x04, x, y
    const key = crypto.createPrivateKey({
        key: { kty: "EC", crv: "P-256", d: d.toString("base64url"), x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") },
        format: "jwk",
    });
    return { publicKey: pub.toString("base64url"), key };
}

export const publicKey = () => vapid().publicKey;

// Only the real browser push services may be called: the address comes from the client, so anything else is refused.
const ALLOWED_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
export function isPushEndpoint(value: unknown): value is string {
    if (typeof value !== "string" || value.length > 1000) return false;
    try {
        const u = new URL(value);
        return u.protocol === "https:" && !u.username && !u.port && ALLOWED_HOSTS.some((h) => h.test(u.hostname));
    } catch {
        return false;
    }
}

export async function subscribe(empno: string, endpoint: string) {
    // One device belongs to whoever signed in on it last.
    await prisma.$executeRaw`insert into hr_push_subscriptions (endpoint, employee_id) values (${endpoint}, ${empno})
        on conflict (endpoint) do update set employee_id = ${empno}, created_at = now()`;
}

export async function unsubscribe(empno: string, endpoint: string) {
    await prisma.$executeRaw`delete from hr_push_subscriptions where endpoint = ${endpoint} and employee_id = ${empno}`;
}

function authHeader(endpoint: string): string {
    const { publicKey: pub, key } = vapid();
    const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.PUSH_CONTACT || "mailto:admin@localhost" })}`;
    const signature = crypto.sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
    return `vapid t=${body}.${signature}, k=${pub}`;
}

/** Wakes every device the person has allowed. Failures never affect the notification itself. */
export async function pushTo(empno: string): Promise<void> {
    try {
        const rows = await prisma.$queryRaw<{ endpoint: string }[]>`select endpoint from hr_push_subscriptions where employee_id = ${empno}`;
        for (const { endpoint } of rows) {
            if (!isPushEndpoint(endpoint)) continue;
            const res = await fetch(endpoint, { method: "POST", headers: { Authorization: authHeader(endpoint), TTL: "86400", Urgency: "high", "Content-Length": "0" }, redirect: "error", signal: AbortSignal.timeout(10_000) });
            if (res.status === 404 || res.status === 410) await prisma.$executeRaw`delete from hr_push_subscriptions where endpoint = ${endpoint}`;
            else if (!res.ok) console.warn(`[push] the push service answered ${res.status}`);
        }
    } catch (e) {
        console.warn("[push] could not send:", e instanceof Error ? e.message : e);
    }
}
