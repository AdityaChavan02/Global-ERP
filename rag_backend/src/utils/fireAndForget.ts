// Run a background side effect that must never take the request (or the
// process) down with it. Covers three failure shapes the ad-hoc
// `import(...).then(x => x().catch(() => {}))` pattern missed:
//   - the dynamic import itself rejecting (module eval error)
//   - the function throwing synchronously before returning its promise
//   - the returned promise rejecting
// All three land in the single trailing catch.
export function fireAndForget(fn: () => Promise<unknown>, label: string): void {
    Promise.resolve()
        .then(fn)
        .catch((e) => console.error(`[fireAndForget:${label}]`, e));
}
