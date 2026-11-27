import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";
const ACCESS_TOKEN_TTL = "15m";

/**
 * The subset of the User record needed to mint an access token. Both the
 * login and refresh paths pass a Prisma User row (or `tokenRecord.user`),
 * which structurally satisfies this.
 */
export interface AccessTokenUser {
    id: number;
    email: string;
    employee_id: string;
    department_id: string | null;
    role: Role;
}

/**
 * Canonical access-token payload. Defined once so the login and refresh
 * endpoints can never drift apart.
 *
 * `empno` is added for the upcoming Row-Level Security work: Postgres RLS
 * policies key project/ownership checks off the employee number, and
 * `employee_id` on the User row *is* that number. It is duplicated under the
 * shorter `empno` name (rather than renamed) so existing code reading
 * `employee_id` keeps working during the migration.
 */
export const buildAccessTokenPayload = (user: AccessTokenUser, actor?: string | null) => ({
    id: user.id,
    email: user.email,
    employee_id: user.employee_id,
    empno: user.employee_id,
    department_id: user.department_id,
    role: user.role,
    // Only for the shared Director login: the person who signed in, so their actions are recorded under their name.
    ...(actor ? { actor } : {}),
});

export const signAccessToken = (user: AccessTokenUser, actor?: string | null): string =>
    jwt.sign(buildAccessTokenPayload(user, actor), JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });

/**
 * The exact JSON object that gets injected into the Postgres session as
 * `request.jwt.claims` before every RLS-scoped query. RLS policies read it
 * via `current_setting('request.jwt.claims', true)::json ->> '<key>'`, so
 * the key names and value types here are a contract with the SQL policies -
 * do not change them without updating every policy.
 *
 * Values are coerced to strings (or empty string) because `->>` yields text
 * and policies compare against text columns; a JSON `null` would compare
 * unequal to everything, which is the safe direction but makes policies
 * harder to reason about.
 */
export interface RlsClaims {
    empno: string;
    role: string;
    department_id: string;
    email: string;
}

type DecodedTokenUser = {
    empno?: unknown;
    employee_id?: unknown;
    role?: unknown;
    department_id?: unknown;
    email?: unknown;
};

export const buildRlsClaims = (tokenUser: DecodedTokenUser | undefined | null): RlsClaims => {
    const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
    return {
        // Tolerate tokens minted before `empno` was added (they age out in 15m).
        empno: str(tokenUser?.empno ?? tokenUser?.employee_id),
        role: str(tokenUser?.role) || Role.EMPLOYEE,
        department_id: str(tokenUser?.department_id),
        email: str(tokenUser?.email),
    };
};
