import cron from "node-cron";

/**
 * Generic daily job registry for the HRMS Notification Engine (HRMS spec
 * Section 4: "A scheduled job (runs daily, e.g. at 6 AM server time) that
 * evaluates trigger rules and inserts notification rows").
 *
 * This module only owns the *scheduling mechanism* - individual business
 * rules (birthday reminders, probation deadlines, comp-off expiry, etc.)
 * register themselves here from their own feature module as each phase is
 * built (Section 12 phasing), rather than this file accumulating a pile of
 * unrelated logic. Each registered job is independently try/caught so one
 * failing job (e.g. a bug in the comp-off expiry check) can never prevent
 * the others (e.g. birthday reminders) from running that day.
 */

type DailyJob = {
    name: string;
    run: () => Promise<void>;
};

const registeredJobs: DailyJob[] = [];

export function registerDailyJob(job: DailyJob) {
    registeredJobs.push(job);
}

export async function runAllDailyJobsOnce(): Promise<void> {
    for (const job of registeredJobs) {
        try {
            console.log(`[Scheduler] Running daily job: ${job.name}`);
            await job.run();
        } catch (error) {
            console.error(`[Scheduler] Daily job "${job.name}" failed:`, error);
        }
    }
}

let started = false;

/** Starts the 6 AM server-time daily cron trigger. Safe to call once at
 * process startup; a second call is a no-op so route/test code that
 * imports this module repeatedly can't accidentally double-schedule. */
export function startDailyScheduler() {
    if (started) return;
    started = true;
    cron.schedule("0 6 * * *", () => {
        void runAllDailyJobsOnce();
    });
    console.log(`[Scheduler] Daily job scheduler started (${registeredJobs.length} job(s) registered), fires 06:00 server time.`);
}
