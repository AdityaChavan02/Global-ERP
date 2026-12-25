import { loadCompanyName } from "./config/companyName";
// Must stay first: it sets the keys the other modules read.
import "./config/bundledKeys";
import app from "./app";
import { sweepExpiredVendorRegistrations } from "./controllers/procurementController";
import { startDailyScheduler } from "./services/scheduler";
import { registerStatutoryDataCheckJob } from "./jobs/statutoryDataCheck.job";
import { registerCompOffExpiryJob } from "./jobs/compOffExpiry.job";
import { registerProbationLeaveExpiryJob } from "./jobs/probationLeaveExpiry.job";
import { registerPhoneTemplateCleanupJob } from "./jobs/phoneTemplates.job";
import { registerMgmtTaskReminders } from "./jobs/mgmtTasks.job";
import { registerDataRetentionJob } from "./jobs/dataRetention.job";
import { registerLeaveYearEndJob } from "./jobs/leaveYearEnd.job";

import { registerLeaveAccrualJob } from "./jobs/leaveAccrual.job";
import { registerCredentialDeliveryJob } from "./jobs/credentialDelivery.job";
import { registerCelebrationsJob } from "./jobs/celebrations.job";
import { registerHrFollowUpJob } from "./jobs/hrFollowUp.job";
import { registerWaitingReminderJob } from "./jobs/waitingReminders.job";
import { registerMissingPunchOutJob } from "./jobs/missingPunchOut.job";
import { registerDeletedPunchPurgeJob } from "./jobs/deletedPunchPurge.job";
import { startAuditArchiveJob } from "./jobs/auditArchive.job";
import { registerSecurityJobs } from "./jobs/security.jobs";
import { registerAssetMaintenanceJob } from "./jobs/assetMaintenance.job";
import { startReminderWorker } from "./jobs/reminderWorker";
import { initAutoTasksJob } from "./jobs/autoTasks.job";
import { startBiometricDeviceHealthWorker } from "./jobs/biometricDeviceHealth.job";
import { assertServerZoneIsIST } from "./services/biometricAttendance.service";
import { assertSafeToRun } from "./config/startupChecks";
import { startZkTecoPollers } from "./services/zktecoPoller.service";
import { initPgVectorIndexes } from "./services/rag/shared/pgVectorIndexInit.service";

const PORT = parseInt(process.env.PORT || "5000", 10);
const VRF_EXPIRY_SWEEP_INTERVAL_MS = 60 * 60 * 1000;

// Safety net. A stray unhandled rejection (e.g. a background side effect whose
// error path was missed) must not silently terminate the API under Node's
// default `--unhandled-rejections=throw`. Log and keep serving; on a true
// uncaught exception, log and exit so the process manager restarts us clean.
process.on("unhandledRejection", (reason) => {
    console.error("[unhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
    console.error("[uncaughtException]", err);
    process.exit(1);
});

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

{
    const problems = assertSafeToRun();
    if (problems.length) {
        console.error(["[startup] Refusing to start:", ...problems.map((p) => " - " + p)].join(String.fromCharCode(10)));
        process.exit(1);
    }
}
const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
    assertServerZoneIsIST();
    runVrfExpirySweep();
    setInterval(runVrfExpirySweep, VRF_EXPIRY_SWEEP_INTERVAL_MS);
    registerStatutoryDataCheckJob();
    registerCompOffExpiryJob();
    registerProbationLeaveExpiryJob();
    registerPhoneTemplateCleanupJob();
    registerMgmtTaskReminders();
    registerDataRetentionJob();
    // The company name printed everywhere; re-read so every running copy follows Company Settings.
    const refreshName = () => loadCompanyName().catch(() => undefined);
    void refreshName();
    setInterval(refreshName, 5 * 60_000).unref();
    registerLeaveYearEndJob();

    registerLeaveAccrualJob();
    registerCredentialDeliveryJob();
    registerCelebrationsJob();
    registerSecurityJobs();
    registerAssetMaintenanceJob();
    registerHrFollowUpJob();
    registerWaitingReminderJob();
    registerMissingPunchOutJob();
    registerDeletedPunchPurgeJob();
    startAuditArchiveJob();
    initAutoTasksJob();
    startDailyScheduler();
    startReminderWorker();
    startBiometricDeviceHealthWorker();
    // Retry until the database is reachable: after a reboot the backend can start before it.
    const startPollers = (attempt = 1) => {
      startZkTecoPollers().catch((err) => {
        console.error(`[zkteco-poller] failed to start (attempt ${attempt}):`, err?.message ?? err);
        setTimeout(() => startPollers(attempt + 1), Math.min(60_000, 5_000 * attempt));
      });
    };
    // In the cloud the terminal is out of reach: the office punch agent sends the punches instead.
    if (process.env.DISABLE_DEVICE_POLLER !== "true") startPollers();
    if (process.env.NON_HR_MODULES === "true") initPgVectorIndexes().catch((err) => console.error("[PgVectorInit] Unexpected failure:", err));
});

// Graceful shutdown. On a deploy or `docker stop` the process gets SIGTERM; as the container's
// first process Node ignores it unless a handler exists, so Docker waits and then kills it,
// dropping in-flight requests. Stop taking new connections, let current requests finish, exit.
let shuttingDown = false;
function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] ${signal} received, finishing in-flight requests`);
    server.close(() => {
        console.log("[shutdown] clean exit");
        process.exit(0);
    });
    setTimeout(() => {
        console.error("[shutdown] forced exit after 10s");
        process.exit(0);
    }, 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
