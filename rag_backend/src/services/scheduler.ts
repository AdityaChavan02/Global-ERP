import cron from "node-cron";
import prisma from "../prisma/client";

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

/**
 * Claim the daily-batch lock. If the API runs on more than one instance, all
 * of them fire the 06:00 cron; this lets exactly one proceed. A lock row less
 * than 6h old means another instance already started the batch (6h > any
 * plausible batch runtime, < the 24h gap to the next run). Best-effort - a DB
 * hiccup here must not stop the batch, so it fails open.
 */
export async function claimDailyBatch(): Promise<boolean> {
    const by = `${process.pid}@${new Date().toISOString()}`;
    try {
        const rows = await prisma.$queryRaw<{ name: string }[]>`
            INSERT INTO job_locks (name, locked_at, locked_by)
            VALUES ('daily-batch', now(), ${by})
            ON CONFLICT (name) DO UPDATE
              SET locked_at = now(), locked_by = ${by}
              WHERE job_locks.locked_at < now() - interval '6 hours'
            RETURNING name`;
        return rows.length > 0;
    } catch (e) {
        console.error("[Scheduler] daily-batch lock check failed; running anyway", e);
        return true;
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
        void (async () => {
            if (!(await claimDailyBatch())) {
                console.log("[Scheduler] daily batch already claimed by another instance; skipping");
                return;
            }
            await runAllDailyJobsOnce();
        })();
    });
    console.log(`[Scheduler] Daily job scheduler started (${registeredJobs.length} job(s) registered), fires 06:00 server time.`);
}
