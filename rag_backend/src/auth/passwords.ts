import * as bcrypt from "bcrypt";

export const BCRYPT_COST = 12;
export const MIN_PASSWORD = 10;
export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, BCRYPT_COST);
/** Compared against when no such login exists, so the answer takes as long as for a real one. */
export const DUMMY_HASH = bcrypt.hashSync("no-such-login-placeholder", BCRYPT_COST);

const COMMON = new Set([
    "password12", "password123", "password1234", "passw0rd123", "qwerty12345", "qwertyuiop", "1234567890", "0123456789",
    "welcome123", "welcome@123", "admin@12345", "admin12345", "india@12345", "iloveyou123", "changeme123", "abcd@12345",
]);

/** Length and not-obvious, in line with current NIST advice: no forced symbols, no forced periodic change. */
export function passwordProblem(password: string, who: { email?: string | null; username?: string | null } = {}): string | null {
    if (password.length < MIN_PASSWORD) return `The new password must be at least ${MIN_PASSWORD} characters.`;
    if (Buffer.byteLength(password, "utf8") > 72) return "The new password is too long (72 characters at most).";
    const lower = password.toLowerCase();
    if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return "That password is too easy to guess. Choose another.";
    const parts = [who.email?.split("@")[0], ...(who.username?.split(/\s+/) ?? [])];
    if (parts.some((p) => p && p.length >= 4 && lower.includes(p.toLowerCase()))) return "Do not use your name or email in the password.";
    return null;
}
