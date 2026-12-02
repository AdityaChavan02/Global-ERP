/**
 * Online, a few minor keys share one entry in Google Secret Manager (SERVICE_KEYS, a small JSON object), so the number
 * of entries stays within the free allowance. This puts them where the rest of the server expects them. It must be the
 * first thing the server imports. Where the keys are set one by one (this PC, tests), nothing happens.
 *
 * Only the keys named here can arrive this way. The keys that protect stored data are never bundled.
 */
const ALLOWED = ["JOBS_KEY", "PUSH_KEY", "ESSL_ADMS_KEY", "MAPS_SERVER_KEY"];

const bundle = process.env.SERVICE_KEYS;
if (bundle) {
    let values: Record<string, unknown>;
    try {
        values = JSON.parse(bundle);
    } catch {
        throw new Error("SERVICE_KEYS is set but cannot be read. The server will not start with keys missing.");
    }
    for (const name of ALLOWED) {
        const value = values[name];
        if (!process.env[name] && typeof value === "string" && value) process.env[name] = value;
    }
}
