/**
 * In-memory guard for the one-off "dump your user roster" (DATA QUERY
 * USERINFO) command the /iclock receiver issues to a device. Kept out of
 * the route module so an HR controller can force a re-pull without a
 * circular import. Process-local by design - at worst a multi-instance
 * deploy asks twice, and the roster ingest is an idempotent upsert.
 */
const settled = new Set<string>();
const forced = new Set<string>();

/**
 * Decide whether to send the roster command on this poll.
 *   - already settled and not forced -> false, no DB hit.
 *   - forced (HR re-pull) -> true, clears the flag.
 *   - first time seeing the serial -> ask unless we already hold a roster
 *     (checked lazily via `hasRoster`).
 * Marks the serial settled either way.
 */
export async function shouldRequestRoster(serial: string, hasRoster: () => Promise<boolean>): Promise<boolean> {
    if (forced.has(serial)) {
        forced.delete(serial);
        settled.add(serial);
        return true;
    }
    if (settled.has(serial)) return false;
    settled.add(serial);
    return !(await hasRoster());
}

/** HR "re-pull roster" action: ask again on the device's next poll. */
export function forceRosterRepull(serial: string): void {
    settled.delete(serial);
    forced.add(serial);
}
