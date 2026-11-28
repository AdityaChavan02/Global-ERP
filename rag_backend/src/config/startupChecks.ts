/**
 * Refuses to start in production with unsafe settings. A mistake here would put salary and identity data on the internet
 * behind a guessable key, so it is a hard stop, not a warning.
 */
export function assertSafeToRun(env: NodeJS.ProcessEnv = process.env): string[] {
    if (env.NODE_ENV !== "production") return [];
    const problems: string[] = [];
    const weak = (v?: string) => !v || v.length < 48 || /your_very_secret|changeme|change_me|password|secret_key/i.test(v);
    if (weak(env.JWT_SECRET)) problems.push("JWT_SECRET is missing, short (under 48 characters) or a placeholder.");
    if (weak(env.PHONE_PUNCH_KEY)) problems.push("PHONE_PUNCH_KEY is missing, short (under 48 characters) or a placeholder.");
    if (weak(env.FIELD_KEY)) problems.push("FIELD_KEY is missing, short (under 48 characters) or a placeholder.");
    if (weak(env.PUSH_KEY)) problems.push("PUSH_KEY is missing, short (under 48 characters) or a placeholder.");
    // On Cloud Run the device feed and the job endpoint face the internet.
    if (env.SINGLE_COOKIE === "true") {
        if (weak(env.JOBS_KEY)) problems.push("JOBS_KEY is missing, short (under 48 characters) or a placeholder.");
        if (!env.ESSL_ADMS_KEY || env.ESSL_ADMS_KEY.length < 24) problems.push("ESSL_ADMS_KEY is missing or short (under 24 characters).");
        if (env.ESSL_LAN_ONLY === "true") problems.push("ESSL_LAN_ONLY must not be set in the cloud.");
    }
    if (env.FIELD_KEY && [env.JWT_SECRET, env.PHONE_PUNCH_KEY, env.PUSH_KEY].includes(env.FIELD_KEY)) problems.push("FIELD_KEY must be different from every other key.");
    if (!env.CORS_ORIGINS || /localhost|127\.0\.0\.1/.test(env.CORS_ORIGINS)) problems.push("CORS_ORIGINS must list only the real public address.");
    if (!env.DATABASE_URL || /postgres:(postgres|password|yqZ)/i.test(env.DATABASE_URL)) problems.push("DATABASE_URL uses a default or previously published password.");
    if (env.JWT_SECRET && env.PHONE_PUNCH_KEY && env.JWT_SECRET === env.PHONE_PUNCH_KEY) problems.push("JWT_SECRET and PHONE_PUNCH_KEY must be different.");
    return problems;
}
