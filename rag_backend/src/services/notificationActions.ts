// Registry for the notification panel's inline "Quick Approve / Quick Reject".
//
// A notification whose category is "approvals" can carry a one-call decision
// path. Rather than the notification controller switching on n.type and
// importing every domain service, each feature module registers its own
// decider here at import time (same pattern as registerDailyJob in
// scheduler.ts). The controller stays a thin dispatcher: look up n.type, call
// it, or fall back to "open this in its own screen".
//
// The decider is handed the notification's relatedEntityId (the leave
// application / comp-off credit / ... id) and the acting user's identity. It
// is expected to enforce its own authorization (via decideApprovalStep) and
// to throw on any failure - AlreadyDecidedError included, which the controller
// maps to HTTP 409.

export type QuickDecideContext = {
    /** EMPNO of the user acting from their own notification inbox. */
    empno: string;
    /** Role the approval engine evaluates the decision against. Only an
     * HR-department HR login is "HR"; everyone else is "EMPLOYEE" (and the
     * MANAGER stage is then authorised by reportingManagerId). */
    role: "EMPLOYEE" | "HR";
    decision: "APPROVED" | "REJECTED";
    /** Why: every decision carries a remark. */
    remark: string;
};

export type QuickDecider = (entityId: string, ctx: QuickDecideContext) => Promise<void>;

const deciders = new Map<string, QuickDecider>();

/** Called once per notification type, from the owning feature module. */
export function registerQuickDecider(notificationType: string, fn: QuickDecider): void {
    if (deciders.has(notificationType)) {
        console.warn(`[notificationActions] quick decider for "${notificationType}" registered twice; keeping the first`);
        return;
    }
    deciders.set(notificationType, fn);
}

export function getQuickDecider(notificationType: string): QuickDecider | undefined {
    return deciders.get(notificationType);
}
