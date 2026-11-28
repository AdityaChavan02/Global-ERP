import prisma from "../prisma/client";
import { ingestPunches, type ParsedPunch } from "./biometricAttendance.service";

/**
 * eSSL / ZKTeco TCP SDK ("pull") client - for devices/software that only
 * support being dialed into on their own LAN, not pushing to a server
 * (e.g. the eTimeTrackLite software this was built against, model MB160).
 * This is a DIFFERENT protocol from the ADMS HTTP "push" path documented in
 * biometric-data-format.md: here Global-ERP is the client, connecting OUT to
 * the device's IP on port 4370 (ZKTeco's default) and polling it.
 *
 * Protocol reference: this reimplements the same wire format as the
 * widely-used pyzk library (github.com/fananimi/pyzk), verified against its
 * source rather than reconstructed from memory, because getting a binary
 * protocol wrong fails silently. Packet layout:
 *
 *   TCP wrapper (8 bytes):    u16 MAGIC_1, u16 MAGIC_2, u32 payloadLength (all LE)
 *   Command header (8 bytes): u16 command, u16 checksum, u16 sessionId, u16 replyId (all LE)
 *   Payload:                  command-specific bytes
 *
 * Checksum: sum 16-bit LE words of (header-with-checksum-zeroed + payload),
 * wrapping at 0xFFFF, then ones'-complement, normalized back into 0-0xFFFF.
 *
 * This has NOT been tested against a live device from this environment (no
 * network path to the factory LAN from here) - the on-site rollout must
 * verify a connection actually succeeds against the real MB160 before
 * relying on it. Every failure mode logs the raw error rather than throwing
 * out of the poll loop, so one bad poll never crashes the server or a
 * dropped connection doesn't spin forever.
 */

import { ZKTecoTcpClient } from "./zktecoClient";
export { makeCommKey, ZKTecoTcpClient, type RawZkAttendanceRecord } from "./zktecoClient";

/** Re-read this far before the newest stored punch, so a device clock that
 *  was briefly wrong, or punches buffered on the device, still get picked up.
 *  Re-sent rows are harmless: the (serial, user, punchAt) key de-duplicates. */
const INGEST_OVERLAP_MS = 7 * 24 * 60 * 60 * 1000;

/** Poll one PULL_TCP device: connect, pull the attendance log, ingest it
 *  through the same fold/shift pipeline the ADMS push path uses, then
 *  disconnect. Never throws - callers run this on an interval per device
 *  and a single bad poll must not stop the next one. */
/** Devices with a poll in flight. A poll that outlives its interval must not
 *  start a second session on the device (the device serves one at a time),
 *  so an overlapping tick is skipped rather than queued. */
const pollsInFlight = new Set<string>();

export async function pollDevice(deviceId: string): Promise<{ ok: boolean; ingested?: number; error?: string }> {
    if (pollsInFlight.has(deviceId)) {
        return { ok: false, error: "the previous poll of this device is still running" };
    }
    pollsInFlight.add(deviceId);
    try {
        return await pollDeviceOnce(deviceId);
    } finally {
        pollsInFlight.delete(deviceId);
    }
}

async function pollDeviceOnce(deviceId: string): Promise<{ ok: boolean; ingested?: number; error?: string }> {
    const device = await prisma.biometricDevice.findUnique({ where: { id: deviceId } });
    if (!device || device.connectionMode !== "PULL_TCP" || !device.ipAddress) {
        return { ok: false, error: "device not found, not in PULL_TCP mode, or missing an ipAddress" };
    }

    const client = new ZKTecoTcpClient(device.ipAddress, device.port, device.commKey);
    try {
        await client.connect();

        // Identity check before any punch is stored: punches are filed under
        // the HR serial, so a wrong serial would mix this device's punches
        // with another device's. Fail closed when the device disagrees.
        const deviceSerial = await client.getSerialNumber();
        if (deviceSerial !== device.serialNumber.trim()) {
            throw new Error(
                `device reports serial ${deviceSerial ?? "(none)"} but the HR record says ${device.serialNumber}; ` +
                "not ingesting until the record is corrected",
            );
        }

        const logs = await client.getAttendanceLogs();

        // Only punches at or after the newest stored one (less an overlap
        // window) are sent to the ingest. The first poll of a new device
        // takes the whole log, which is the historical backfill.
        const newest = await prisma.biometricPunch.aggregate({
            where: { deviceSerial: device.serialNumber },
            _max: { punchAt: true },
        });
        const since = newest._max.punchAt ? new Date(newest._max.punchAt.getTime() - INGEST_OVERLAP_MS) : null;

        const events: ParsedPunch[] = logs
            .filter((r) => !since || r.punchAt >= since)
            .map((r) => ({
                deviceUserId: r.deviceUserId,
                punchAt: r.punchAt,
                deviceStatus: null,
                verifyMode: String(r.verifyMode),
                rawLine: `zkteco-tcp-pull:${r.deviceUserId}:${r.punchAt.toISOString()}`,
            }));
        const result = await ingestPunches({ deviceSerial: device.serialNumber, events });
        await client.disconnect();

        await prisma.biometricDevice.update({
            where: { id: deviceId },
            data: { lastSeenAt: new Date(), lastPolledAt: new Date(), lastPollError: null },
        });
        return { ok: true, ingested: result.stored };
    } catch (err: any) {
        try { await client.disconnect(); } catch { /* already broken */ }
        const message = err?.message ?? String(err);
        console.error(`[zkteco-poller] poll failed for device ${device.name} (${device.ipAddress}:${device.port}):`, message);
        await prisma.biometricDevice.update({
            where: { id: deviceId },
            data: { lastPolledAt: new Date(), lastPollError: message.slice(0, 500) },
        }).catch(() => {});
        return { ok: false, error: message };
    }
}

const runningTimers = new Map<string, NodeJS.Timeout>();

/** Starts one interval-based poll loop per active PULL_TCP device. Call once
 *  at server bootstrap; safe to call again (e.g. after a device is added or
 *  its poll interval is edited) - it reschedules from scratch. */
export async function startZkTecoPollers(): Promise<void> {
    for (const timer of runningTimers.values()) clearInterval(timer);
    runningTimers.clear();

    const devices = await prisma.biometricDevice.findMany({
        where: { connectionMode: "PULL_TCP", isActive: true, ipAddress: { not: null } },
    });
    for (const device of devices) {
        const intervalMs = Math.max(15, device.pollIntervalSec) * 1000;
        console.log(`[zkteco-poller] starting poll loop for "${device.name}" (${device.ipAddress}:${device.port}) every ${device.pollIntervalSec}s`);
        const timer = setInterval(() => { void pollDevice(device.id); }, intervalMs);
        runningTimers.set(device.id, timer);
        void pollDevice(device.id); // immediate first poll, don't wait a full interval
    }
}
