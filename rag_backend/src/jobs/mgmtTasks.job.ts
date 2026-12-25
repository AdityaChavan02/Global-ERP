import { runReminders } from "../services/mgmtTasks.service";

/** Looks for due management-task reminders every few minutes. */
export function registerMgmtTaskReminders() {
    const tick = () => runReminders().catch((e) => console.error("[mgmt-tasks] reminders failed:", e));
    setTimeout(tick, 60_000).unref();
    setInterval(tick, 5 * 60_000).unref();
}
