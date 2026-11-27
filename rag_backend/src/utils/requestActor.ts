import { AsyncLocalStorage } from "async_hooks";

/**
 * The shared Director login is used by more than one person. Whoever signs in states their name, it travels inside the
 * session, and every audit row written during that request names them instead of the shared account.
 */
const store = new AsyncLocalStorage<{ actor?: string }>();
export const runWithActor = <T>(actor: string | undefined, fn: () => T): T => store.run({ actor }, fn);
export const currentActor = (): string | undefined => store.getStore()?.actor;
