import { Router, Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "crypto";
import { rateLimit } from "../middleware/security";
import { claimDailyBatch, runAllDailyJobsOnce } from "../services/scheduler";
import { tick as remindersTick } from "../jobs/reminderWorker";
import { tick as devicesTick } from "../jobs/biometricDeviceHealth.job";
import { checkForTrouble } from "../jobs/security.jobs";
import { announceReports } from "../services/salaryLedger.service";

/**
 * A cloud server that scales to zero cannot rely on its own timers. Cloud Scheduler calls these instead, with the key
 * in JOBS_KEY. Without that setting the address does not exist. Every job is safe to run twice.
 */
function keyed(req: Request, res: Response, next: NextFunction) {
    const want = Buffer.from(process.env.JOBS_KEY || "");
    const given = Buffer.from(String(req.get("x-jobs-key") ?? ""));
    if (!want.length || given.length !== want.length || !timingSafeEqual(given, want)) return res.status(404).json({ message: "Not found" });
    next();
}

async function each(work: Array<[string, () => Promise<unknown>]>) {
    const done: Record<string, string> = {};
    for (const [name, run] of work) {
        try { await run(); done[name] = "ok"; }
        catch (e) { console.error(`[jobs] ${name} failed:`, e); done[name] = "failed"; }
    }
    return done;
}

const router = Router();
router.use(rateLimit({ windowMs: 60_000, max: 12 }), keyed);

router.post("/run/frequent", async (_req, res) => {
    res.json(await each([["reminders", remindersTick], ["devices", devicesTick], ["security", checkForTrouble], ["salary-report", announceReports]]));
});
router.post("/run/daily", async (_req, res) => {
    if (!(await claimDailyBatch())) return res.json({ daily: "already done" });
    await runAllDailyJobsOnce();
    return res.json({ daily: "ok" });
});
/** What the server sees as the caller's address: used once after deployment to set TRUST_PROXY_HOPS correctly. */
router.post("/whoami", (req, res) => { res.json({ ip: req.ip, forwarded: req.get("x-forwarded-for") ?? null }); });

export default router;
