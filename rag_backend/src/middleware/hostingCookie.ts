import { Request, Response, NextFunction } from "express";

/**
 * Firebase Hosting passes only a cookie named "__session" on to Cloud Run. With SINGLE_COOKIE=true the two sign-in
 * cookies travel inside it: unpacked here on the way in, packed on the way out. The rest of the server does not change,
 * and the cookie keeps HttpOnly, Secure, SameSite and no lifetime of its own.
 */
const NAME = "__session";
const OURS = ["access_token", "refresh_token", "student_token"] as const;
type Ours = (typeof OURS)[number];
const OPTIONS = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };

export const singleCookie = () => process.env.SINGLE_COOKIE === "true";

export function unpack(raw: unknown): Partial<Record<Ours, string>> {
    if (typeof raw !== "string" || !raw) return {};
    try {
        const o = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
        return Object.fromEntries(OURS.filter((k) => typeof o[k] === "string").map((k) => [k, o[k]]));
    } catch {
        return {};
    }
}
export const pack = (values: Partial<Record<Ours, string>>) => Buffer.from(JSON.stringify(values), "utf8").toString("base64url");

export function hostingCookie(req: Request & { cookies?: Record<string, string> }, res: Response, next: NextFunction) {
    if (!singleCookie()) return next();
    const current = unpack(req.cookies?.[NAME]);
    req.cookies = { ...(req.cookies ?? {}), ...current };

    const set = res.cookie.bind(res) as (n: string, v: string, o?: object) => Response;
    const clear = res.clearCookie.bind(res) as (n: string, o?: object) => Response;
    const write = () => {
        // Only one __session header leaves, carrying the latest values.
        const header = res.getHeader("Set-Cookie");
        const others = (Array.isArray(header) ? header : header ? [String(header)] : []).filter((h) => !h.startsWith(`${NAME}=`));
        if (others.length) res.setHeader("Set-Cookie", others);
        else res.removeHeader("Set-Cookie");
        if (Object.keys(current).length) set(NAME, pack(current), OPTIONS);
        else clear(NAME, OPTIONS);
    };
    res.cookie = ((name: string, value: string, options?: object) => {
        if (!OURS.includes(name as Ours)) return set(name, value, options);
        current[name as Ours] = value;
        write();
        return res;
    }) as Response["cookie"];
    res.clearCookie = ((name: string, options?: object) => {
        if (!OURS.includes(name as Ours)) return clear(name, options);
        delete current[name as Ours];
        write();
        return res;
    }) as Response["clearCookie"];
    next();
}
