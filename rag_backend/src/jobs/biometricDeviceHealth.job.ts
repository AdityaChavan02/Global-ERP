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
        if (staleMs <= OFFLINE_THRESHOLD_MS) {
            await checkPunchesFlowing(device, hrEmpnos, now, dayKey);
            continue;
        }

        const staleMinutes = device.lastSeenAt ? Math.round(staleMs / 60_000) : null;
        const label = device.name || device.serialNumber;

        for (const hrEmpno of hrEmpnos) {
            try {
                await NotificationService.send({
                    recipientEmployeeId: hrEmpno,
                    type: "biometric_device_offline",
                    title: `Attendance device "${label}" has gone silent`,
                    body: staleMinutes
                        ? `No contact from the terminal or the office PC for ${staleMinutes} minutes. ${device.lastPollError ? `Last message: ${device.lastPollError} ` : ""}Most likely: the terminal has no power, its network cable or Wi-Fi is down, or the office PC that relays its punches is off. Punches stay on the terminal and are loaded when it is back.`
                        : `Not connected yet. Please check its network.`,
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

/** Working hours (Mon to Sat, 09:30 to 19:00 India time). Used so a quiet night is not reported as a fault. */
const inWorkingHours = (t = new Date()) => {
    const ist = new Date(t.getTime() + 330 * 60_000);
    const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes(), dow = ist.getUTCDay();
    return dow !== 0 && mins >= 9 * 60 + 30 && mins <= 19 * 60;
};

/**
 * The device answers, yet nothing has been saved for hours in the working day: the quiet failure (a key that is not
 * accepted, a changed setting). Said plainly to HR with the reason the server has, once a day.
 */
async function checkPunchesFlowing(device: { id: string; name: string | null; serialNumber: string; lastPollError: string | null }, hrEmpnos: string[], now: number, dayKey: string) {
    if (!inWorkingHours(new Date(now))) return;
    const last = await prisma.biometricPunch.aggregate({ where: { deviceSerial: device.serialNumber }, _max: { punchAt: true } });
    const gapMs = last._max.punchAt ? now - last._max.punchAt.getTime() : Infinity;
    if (gapMs < 3 * 60 * 60_000 && !device.lastPollError) return;
    const hours = Number.isFinite(gapMs) ? Math.round(gapMs / 3_600_000) : null;
    const why = device.lastPollError ?? "The terminal is answering but no punch has been saved. Check that punches are being taken on the terminal itself.";
    for (const hrEmpno of hrEmpnos) {
        await NotificationService.send({
            recipientEmployeeId: hrEmpno, type: "biometric_punches_missing",
            title: `Attendance terminal "${device.name || device.serialNumber}" is connected but punches are not being saved`,
            body: `${hours ? `No punch saved for ${hours} hours. ` : ""}${why}`,
            relatedEntityType: "BiometricDevice", relatedEntityId: device.id, severity: "critical", requiresAction: true,
            dedupeKey: `device-flow:${device.id}:${dayKey}`,
        }).catch(() => undefined);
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
