import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { reconcile } from "../services/biometricAttendance.service";
import { NotificationService } from "../services/notification.service";
import { usersHolding } from "../utils/areaAccess";
import { registerDailyJob } from "../services/scheduler";

/**
 * Two jobs in one 15-minute tick, both aimed at the same problem: the eSSL
 * device drops off the network for hours at a stretch on an ordinary day,
 * and nobody finds out until someone can't see their own punch.
 *
 *  1. Self-heal: reconcile() re-resolves any newly-unmapped punches and
 *     re-folds every employee-day touched in the last 2 days. The device
 *     itself pushes live the moment it has connectivity - this job doesn't
 *     make it push any sooner - but if a fold failed transiently, or the
 *     device dumps a backlog outside of a live push (a getrequest replay),
 *     this is what actually turns those raw rows into attendance records
 *     without someone having to click "reconcile" by hand.
 *  2. Watchdog: hr_biometric_devices.last_seen_at is bumped on *every*
 *     request the device makes (see iclock.routes.ts), including the plain
 *     GET /iclock/cdata handshake it polls every few minutes regardless of
 *     whether anyone punched - so a stale last_seen_at is a reliable signal
 *     the device (or its network) is actually down, not just quiet. HR gets
 *     one in-app notification per device per calendar day (dedupeKey), so a
 *     multi-hour outage doesn't turn into a flood of pings every 15 minutes.
 */

const INTERVAL_MS = 15 * 60 * 1000;
const OFFLINE_THRESHOLD_MS = 45 * 60 * 1000;
const RECONCILE_WINDOW_DAYS = 2;

let started = false;

async function selfHealReconcile(pendingOnly = true) {
    const to = new Date();
    const from = new Date(to.getTime() - RECONCILE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    try {
        const result = await reconcile({ from, to, pendingOnly });
        if (result.reResolved > 0 || result.foldedDays > 0) {
            console.log(`[BiometricDeviceHealth] reconcile: ${result.reResolved} re-resolved, ${result.foldedDays} day(s) re-folded`);
        }
    } catch (err) {
        console.error("[BiometricDeviceHealth] reconcile failed:", err);
    }
}

async function checkDeviceHealth() {
    const devices = await prisma.biometricDevice.findMany({ where: { isActive: true } });
    if (devices.length === 0) return;

    const hrUsers = await usersHolding("attendance", "edit");
    const hrEmpnos = Array.from(new Set(hrUsers.map((u) => u.employee_id))).filter(Boolean) as string[];
    if (hrEmpnos.length === 0) return;

    const now = Date.now();
    const dayKey = new Date().toISOString().slice(0, 10);

    for (const device of devices) {
        const staleMs = device.lastSeenAt ? now - device.lastSeenAt.getTime() : Infinity;
        if (staleMs <= OFFLINE_THRESHOLD_MS) continue;

        const staleMinutes = device.lastSeenAt ? Math.round(staleMs / 60_000) : null;
        const label = device.name || device.serialNumber;

        for (const hrEmpno of hrEmpnos) {
            try {
                await NotificationService.send({
                    recipientEmployeeId: hrEmpno,
                    type: "biometric_device_offline",
                    title: `Attendance device "${label}" has gone silent`,
                    body: staleMinutes
                        ? `No contact from this device for ${staleMinutes} minutes (last seen ${device.lastSeenAt!.toISOString()}). Punches during this window won't show up until it reconnects - check its network/power.`
                        : `This device has never contacted the server. Check its network setup.`,
                    relatedEntityType: "BiometricDevice",
                    relatedEntityId: device.id,
                    severity: "critical",
                    requiresAction: true,
                    dedupeKey: `device-offline:${device.id}:${dayKey}`,
                });
            } catch (err) {
                console.error(`[BiometricDeviceHealth] failed to notify ${hrEmpno} about device ${device.id}:`, err);
            }
        }
    }
}

export async function tick() {
    await selfHealReconcile();
    await checkDeviceHealth();
}

export function startBiometricDeviceHealthWorker() {
    if (started) return;
    started = true;
    // Once a day every recent day is read again in full, in case a rule or a roster changed under it.
    registerDailyJob({ name: "attendance-full-reread", run: () => selfHealReconcile(false) });
    void tick();
    setInterval(() => void tick().catch((e) => console.error("[BiometricDeviceHealth]", e)), INTERVAL_MS);
    console.log("[BiometricDeviceHealth] started, ticks every 15m (reconcile self-heal + offline watchdog)");
}
