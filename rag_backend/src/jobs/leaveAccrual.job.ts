import { registerDailyJob } from "../services/scheduler";
import { runCatchUpAccrualForAllEmployees } from "../services/leaveAccrual.service";

/**
 * Monthly casual-leave accrual (1 per month for every employee). It was never
 * wired to the scheduler before, so balances never grew. Runs with the daily
 * batch and once at start-up; both are idempotent per employee-month.
 */
export function registerLeaveAccrualJob() {
    const run = async () => {
        const { processed } = await runCatchUpAccrualForAllEmployees();
        console.log(`[leave-accrual] checked ${processed} employee(s)`);
    };
    registerDailyJob({ name: "monthly-leave-accrual", run });
    run().catch((err) => console.error("[leave-accrual] start-up run failed:", err));
}
