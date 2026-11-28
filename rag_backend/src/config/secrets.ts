/** The signing secret. There is deliberately no built-in fallback: a guessable default would let anyone forge a sign-in. */
export function jwtSecret(): string {
    const s = process.env.JWT_SECRET;
    if (s) return s;
    if (process.env.NODE_ENV === "test") return "test-only-signing-secret";
    throw new Error("JWT_SECRET is not set");
}
