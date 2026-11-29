/** A usable single address that mail can reach (internal test domains never can). */
export const reachable = (a: string | null | undefined): a is string =>
    !!a && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(a.trim()) && !/\.(local|invalid|test|example)$/i.test(a.trim());

/**
 * The login address, if it is also a mailbox. A company may give sign-in names on its own domain to people who have no
 * mailbox there; LOGIN_ONLY_DOMAINS (comma separated) lists such domains, so codes and passwords are never sent into
 * one. A real mailbox on that domain still counts when it is entered on the person's employee record.
 */
export function loginMailbox(email: string | null | undefined): string | null {
    if (!reachable(email)) return null;
    const domain = email.trim().split("@")[1].toLowerCase();
    const loginOnly = (process.env.LOGIN_ONLY_DOMAINS || "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
    return loginOnly.includes(domain) ? null : email.trim();
}
