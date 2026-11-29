import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import prisma from "../prisma/client";

/**
 * Passkeys as the second sign-in step (compliance register C1): the person confirms with their device's fingerprint,
 * face or screen lock. Nothing to scan or type, and a fake copy of the site cannot use it, because each passkey is
 * bound to the site's own name. The server keeps only the public key.
 */
type Row = { id: string; public_key: Buffer; counter: bigint; transports: string[] };

export type Site = { origin: string; rpID: string };

/** The address the request came from, accepted only if it is one of this app's own. */
export function siteOf(origin: string | undefined): Site | null {
    if (!origin) return null;
    let host: string;
    try { host = new URL(origin).hostname; } catch { return null; }
    const allowed = (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173").split(",").map((s) => s.trim());
    const local = process.env.NODE_ENV !== "production" && host === "localhost";
    return allowed.includes(origin) || local ? { origin, rpID: host } : null;
}

// One question at a time per person, good for five minutes. The server runs as one instance.
const asked = new Map<number, { challenge: string; until: number }>();
const remember = (userId: number, challenge: string) => asked.set(userId, { challenge, until: Date.now() + 5 * 60_000 });
const recall = (userId: number) => {
    const a = asked.get(userId);
    asked.delete(userId);
    return a && a.until > Date.now() ? a.challenge : null;
};

const keysOf = (userId: number) =>
    prisma.$queryRaw<Row[]>`select id, public_key, counter, transports from user_passkeys where user_id = ${userId}`;

export const hasPasskey = async (userId: number) => (await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from user_passkeys where user_id = ${userId}`)[0].n > 0;

export async function registrationOptions(user: { id: number; email: string; username: string }, site: Site) {
    const have = await keysOf(user.id);
    const options = await generateRegistrationOptions({
        rpName: "ClusterHR", rpID: site.rpID,
        userID: new TextEncoder().encode(`user-${user.id}`), userName: user.email, userDisplayName: user.username,
        attestationType: "none",
        excludeCredentials: have.map((k) => ({ id: k.id, transports: k.transports as never })),
        authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    });
    remember(user.id, options.challenge);
    return options;
}

export async function register(userId: number, response: unknown, site: Site): Promise<boolean> {
    const challenge = recall(userId);
    if (!challenge || !response) return false;
    try {
        const v = await verifyRegistrationResponse({ response: response as never, expectedChallenge: challenge, expectedOrigin: site.origin, expectedRPID: site.rpID, requireUserVerification: true });
        if (!v.verified || !v.registrationInfo) return false;
        const c = v.registrationInfo.credential;
        await prisma.$executeRaw`insert into user_passkeys (id, user_id, public_key, counter, transports) values (${c.id}, ${userId}, ${Buffer.from(c.publicKey)}, ${c.counter}, ${c.transports ?? []}) on conflict (id) do nothing`;
        return true;
    } catch (e) {
        console.warn("[passkey] registration refused:", e instanceof Error ? e.message : e);
        return false;
    }
}

export async function signInOptions(userId: number, site: Site) {
    const have = await keysOf(userId);
    const options = await generateAuthenticationOptions({ rpID: site.rpID, userVerification: "required", allowCredentials: have.map((k) => ({ id: k.id, transports: k.transports as never })) });
    remember(userId, options.challenge);
    return options;
}

export async function signIn(userId: number, response: { id?: string } | undefined, site: Site): Promise<boolean> {
    const challenge = recall(userId);
    const key = (await keysOf(userId)).find((k) => k.id === response?.id);
    if (!challenge || !key) return false;
    try {
        const v = await verifyAuthenticationResponse({
            response: response as never, expectedChallenge: challenge, expectedOrigin: site.origin, expectedRPID: site.rpID, requireUserVerification: true,
            credential: { id: key.id, publicKey: new Uint8Array(key.public_key), counter: Number(key.counter), transports: key.transports as never },
        });
        if (!v.verified) return false;
        await prisma.$executeRaw`update user_passkeys set counter = ${v.authenticationInfo.newCounter}, last_used_at = now() where id = ${key.id}`;
        return true;
    } catch (e) {
        console.warn("[passkey] sign-in refused:", e instanceof Error ? e.message : e);
        return false;
    }
}

export const removeAll = (userId: number) => prisma.$executeRaw`delete from user_passkeys where user_id = ${userId}`;
