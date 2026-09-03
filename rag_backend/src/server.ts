import app from "./app";
import { sweepExpiredVendorRegistrations } from "./controllers/procurementController";
import { startDailyScheduler } from "./services/scheduler";
import { registerStatutoryDataCheckJob } from "./jobs/statutoryDataCheck.job";
import { registerCompOffExpiryJob } from "./jobs/compOffExpiry.job";
import { registerLeaveYearEndJob } from "./jobs/leaveYearEnd.job";
import { registerCredentialDeliveryJob } from "./jobs/credentialDelivery.job";
import { startReminderWorker } from "./jobs/reminderWorker";
import { initAutoTasksJob } from "./jobs/autoTasks.job";

const PORT = parseInt(process.env.PORT || "5000", 10);
const VRF_EXPIRY_SWEEP_INTERVAL_MS = 60 * 60 * 1000;

async function runVrfExpirySweep() {
    try {
        const result = await sweepExpiredVendorRegistrations();
        if (result.checked > 0) {
            console.log(
                `VRF expiry sweep processed ${result.checked} forms: ${result.autoSubmitted} auto-submitted, ${result.expired} expired.`
            );
        }
    } catch (error) {
        console.error("VRF expiry sweep failed:", error);
    }
}

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
    runVrfExpirySweep();
    setInterval(runVrfExpirySweep, VRF_EXPIRY_SWEEP_INTERVAL_MS);
    registerStatutoryDataCheckJob();
    registerCompOffExpiryJob();
    registerLeaveYearEndJob();
    registerCredentialDeliveryJob();
    initAutoTasksJob();
    startDailyScheduler();
    startReminderWorker();
});
