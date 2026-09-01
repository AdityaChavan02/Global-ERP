import { PrismaClient } from "@prisma/client";
import defaultPrisma from "./client";
import { RlsClaims } from "../auth/rlsClaims";

/**
 * Row-Level Security-bound Prisma client.
 *
 * Background: the default client (`./client.ts`) connects to Postgres as a
 * role with `BYPASSRLS`, so RLS policies never apply to it. That client
 * stays as-is for system work (login, migrations, cron, unauthenticated
 * routes). Per authenticated request we additionally build an *RLS* client
 * here that:
 *
 *   1. connects as the least-privilege `erp_app` role (no BYPASSRLS), and
 *   2. injects the caller's JWT claims into the Postgres session as
 *      `request.jwt.claims` for the duration of each query, so policies can
 *      read them via
 *      `current_setting('request.jwt.claims', true)::json ->> '<key>'`.
 *
 * Because connections are pooled (Supabase transaction-mode pooler), the
 * claims cannot be SET once per connection — they must be scoped to a
 * transaction with `set_config(..., true)` (local) so Postgres discards
 * them at COMMIT/ROLLBACK and they never leak to the next borrower of that
 * connection. Every operation on the returned client therefore runs inside
 * its own tiny transaction: `set_config` first, then the real query.
 */

let baseRlsClient: PrismaClient | null = null;
let warnedNoRlsUrl = false;

/**
 * The shared underlying client for the RLS role. Lazily constructed.
 *
 * Staged rollout: if `RLS_DATABASE_URL` is not configured yet, fall back to
 * the default (BYPASSRLS) client and warn loudly, ONCE. Routes keep working
 * exactly as they did before the rollout — the DB policies are already in
 * place, they are simply not being enforced for this connection until the
 * dedicated `erp_app` URL is wired in. Setting the env var is the switch
 * that activates enforcement, with no code change or redeploy of logic.
 */
const getBaseRlsClient = (): PrismaClient => {
    if (baseRlsClient) return baseRlsClient;

    const url = process.env.RLS_DATABASE_URL;
    if (!url) {
        if (!warnedNoRlsUrl) {
            warnedNoRlsUrl = true;
            console.warn(
                "[RLS] RLS_DATABASE_URL is not set — req.db is running on the BYPASSRLS " +
                "connection, so Row-Level Security is NOT being enforced. Set RLS_DATABASE_URL " +
                "to the erp_app transaction-pooler URL to activate enforcement."
            );
        }
        baseRlsClient = defaultPrisma as unknown as PrismaClient;
        return baseRlsClient;
    }

    baseRlsClient = new PrismaClient({ datasources: { db: { url } } });
    return baseRlsClient;
};

export type RlsClient = ReturnType<typeof buildRlsClient>;

const buildRlsClient = (base: PrismaClient, claims: RlsClaims) => {
    const claimsJson = JSON.stringify(claims);

    return base.$extends({
        name: "rls-claims",
        query: {
            async $allOperations({ args, query }) {
                // Sequential-array transaction: both statements run on the
                // same connection, in the same transaction, in order. The
                // `true` third arg to set_config makes it transaction-local,
                // so it is rolled back automatically and never leaks.
                const [, result] = await base.$transaction([
                    base.$executeRaw`SELECT set_config('request.jwt.claims', ${claimsJson}, true)`,
                    query(args),
                ]);
                return result;
            },
        },
    });
};

/**
 * Build a request-scoped RLS client for the given claims. Cheap: it is a
 * lightweight proxy over the shared base client, not a new connection pool.
 */
export const createRlsClient = (claims: RlsClaims): RlsClient =>
    buildRlsClient(getBaseRlsClient(), claims);

/** For tests / graceful shutdown. Never disconnects the shared default
 *  client (only a dedicated erp_app client this module created). */
export const disconnectRlsClient = async (): Promise<void> => {
    if (baseRlsClient && baseRlsClient !== (defaultPrisma as unknown as PrismaClient)) {
        await baseRlsClient.$disconnect();
    }
    baseRlsClient = null;
};
