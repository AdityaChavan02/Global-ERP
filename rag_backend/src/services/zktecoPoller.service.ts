import net from "node:net";
import prisma from "../prisma/client";
import { ingestPunches, normalizeCode, type ParsedPunch } from "./biometricAttendance.service";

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

const MAGIC_1 = 0x5050;
const MAGIC_2 = 0x7d82;
const USHRT_MAX = 0xffff;

const CMD_CONNECT = 1000;
const CMD_EXIT = 1001;
const CMD_ACK_OK = 2000;
const CMD_ACK_UNAUTH = 2005;
const CMD_DATA = 1501;
const CMD_FREE_DATA = 1502;
const CMD_PREPARE_BUFFER = 1503;
const CMD_READ_BUFFER = 1504;
const CMD_ATTLOG_RRQ = 13;
const CMD_AUTH = 1102;
const FCT_ATTLOG = 1;

function createChecksum(buf: Buffer): number {
    let checksum = 0;
    let offset = 0;
    let remaining = buf.length;
    while (remaining > 1) {
        checksum += buf.readUInt16LE(offset);
        offset += 2;
        remaining -= 2;
        if (checksum > USHRT_MAX) checksum -= USHRT_MAX;
    }
    if (remaining) checksum += buf[offset];
    while (checksum > USHRT_MAX) checksum -= USHRT_MAX;
    checksum = ~checksum;
    while (checksum < 0) checksum += USHRT_MAX;
    return checksum & USHRT_MAX;
}

/** Builds the 8-byte command header + payload. Faithfully reproduces pyzk's
 *  __create_header, including its quirk of computing the checksum over the
 *  header BEFORE reply_id's wraparound increment is applied, then sending
 *  the header WITH the incremented reply_id - real devices accept this. */
function createHeader(command: number, sessionId: number, replyId: number, payload: Buffer): { packet: Buffer; nextReplyId: number } {
    const preHeader = Buffer.alloc(8);
    preHeader.writeUInt16LE(command, 0);
    preHeader.writeUInt16LE(0, 2); // checksum placeholder
    preHeader.writeUInt16LE(sessionId, 4);
    preHeader.writeUInt16LE(replyId, 6);
    const checksum = createChecksum(Buffer.concat([preHeader, payload]));

    let nextReplyId = replyId + 1;
    if (nextReplyId >= USHRT_MAX) nextReplyId -= USHRT_MAX;

    const finalHeader = Buffer.alloc(8);
    finalHeader.writeUInt16LE(command, 0);
    finalHeader.writeUInt16LE(checksum, 2);
    finalHeader.writeUInt16LE(sessionId, 4);
    finalHeader.writeUInt16LE(nextReplyId, 6);
    return { packet: Buffer.concat([finalHeader, payload]), nextReplyId };
}

function createTcpTop(packet: Buffer): Buffer {
    const top = Buffer.alloc(8);
    top.writeUInt16LE(MAGIC_1, 0);
    top.writeUInt16LE(MAGIC_2, 2);
    top.writeUInt32LE(packet.length, 4);
    return Buffer.concat([top, packet]);
}

/** ZKTeco's encoded timestamp -> JS Date, per pyzk's __decode_time. */
function decodeZkTime(encoded: number): Date {
    let t = encoded;
    const second = t % 60; t = Math.floor(t / 60);
    const minute = t % 60; t = Math.floor(t / 60);
    const hour = t % 24; t = Math.floor(t / 24);
    const day = (t % 31) + 1; t = Math.floor(t / 31);
    const month = (t % 12) + 1; t = Math.floor(t / 12);
    const year = t + 2000;
    return new Date(year, month - 1, day, hour, minute, second);
}

export interface RawZkAttendanceRecord {
    deviceUserId: string;
    punchAt: Date;
    verifyMode: number;
}

class ZKTecoTcpClient {
    private socket: net.Socket | null = null;
    private recvBuffer = Buffer.alloc(0);
    private pendingReads: Array<{ need: number; resolve: (b: Buffer) => void; reject: (e: Error) => void }> = [];
    private sessionId = 0;
    private replyId = USHRT_MAX - 1;

    constructor(private host: string, private port: number, private timeoutMs = 8000) {}

    async connect(): Promise<void> {
        await new Promise<void>((resolve, reject) => {
            const sock = new net.Socket();
            sock.setTimeout(this.timeoutMs);
            sock.once("error", (err) => reject(err));
            sock.once("timeout", () => reject(new Error(`connection to ${this.host}:${this.port} timed out after ${this.timeoutMs}ms`)));
            sock.connect(this.port, this.host, () => resolve());
            this.socket = sock;
        });
        const sock = this.socket!;
        sock.removeAllListeners("error");
        sock.removeAllListeners("timeout");
        sock.on("data", (chunk: string | Buffer) => this.onData(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        sock.on("error", (err) => this.failAllPending(err));
        sock.on("close", () => this.failAllPending(new Error("socket closed")));

        const { code, sessionId } = await this.sendCommand(CMD_CONNECT, Buffer.alloc(0));
        this.sessionId = sessionId;
        if (code === CMD_ACK_UNAUTH) {
            // Device has a comm key set - not supported by most LAN-only
            // installs (including the one this was built against), so we
            // only implement the unauthenticated path for now. Surface a
            // clear error rather than silently failing auth.
            throw new Error("device requires authentication (comm key) - not yet supported");
        }
        if (code !== CMD_ACK_OK) {
            throw new Error(`unexpected CMD_CONNECT response code ${code}`);
        }
        void CMD_AUTH; // reserved for when comm-key auth is implemented
    }

    private onData(chunk: Buffer) {
        this.recvBuffer = Buffer.concat([this.recvBuffer, chunk]);
        while (this.pendingReads.length > 0 && this.recvBuffer.length >= this.pendingReads[0].need) {
            const { need, resolve } = this.pendingReads.shift()!;
            resolve(this.recvBuffer.subarray(0, need));
            this.recvBuffer = this.recvBuffer.subarray(need);
        }
    }

    private failAllPending(err: Error) {
        const pending = this.pendingReads.splice(0);
        for (const p of pending) p.reject(err);
    }

    private readExact(n: number, timeoutMs = this.timeoutMs): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            if (this.recvBuffer.length >= n) {
                const out = this.recvBuffer.subarray(0, n);
                this.recvBuffer = this.recvBuffer.subarray(n);
                resolve(out);
                return;
            }
            const entry = { need: n, resolve, reject };
            this.pendingReads.push(entry);
            const timer = setTimeout(() => {
                const idx = this.pendingReads.indexOf(entry);
                if (idx >= 0) this.pendingReads.splice(idx, 1);
                reject(new Error(`timed out waiting for ${n} bytes from device`));
            }, timeoutMs);
            const wrappedResolve = entry.resolve;
            entry.resolve = (b) => { clearTimeout(timer); wrappedResolve(b); };
        });
    }

    /** Send one command and read back exactly one TCP-wrapped reply. */
    private async sendCommand(command: number, payload: Buffer): Promise<{ code: number; sessionId: number; replyId: number; payload: Buffer }> {
        const { packet, nextReplyId } = createHeader(command, this.sessionId, this.replyId, payload);
        this.replyId = nextReplyId;
        this.socket!.write(createTcpTop(packet));

        const top = await this.readExact(8);
        const magic1 = top.readUInt16LE(0);
        const magic2 = top.readUInt16LE(2);
        const length = top.readUInt32LE(4);
        if (magic1 !== MAGIC_1 || magic2 !== MAGIC_2) {
            throw new Error(`bad TCP wrapper magic (got 0x${magic1.toString(16)}/0x${magic2.toString(16)}) - not a ZKTeco device or protocol mismatch`);
        }
        const body = await this.readExact(length);
        const header = body.subarray(0, 8);
        return {
            code: header.readUInt16LE(0),
            sessionId: header.readUInt16LE(4),
            replyId: header.readUInt16LE(6),
            payload: body.subarray(8),
        };
    }

    /**
     * The "buffered read" flow used for potentially-large data like the
     * attendance log: request a buffer (CMD_PREPARE_BUFFER) for a given
     * device function (FCT_ATTLOG etc), then either get the data back
     * inline (small logs) or read it back in CMD_READ_BUFFER chunks.
     */
    private async readWithBuffer(command: number, fct: number): Promise<Buffer> {
        const MAX_CHUNK = 0xffc0;
        const req = Buffer.alloc(11);
        req.writeInt8(1, 0);
        req.writeInt16LE(command, 1);
        req.writeInt32LE(fct, 3);
        req.writeInt32LE(0, 7);

        const prep = await this.sendCommand(CMD_PREPARE_BUFFER, req);
        if (prep.code === CMD_DATA) {
            // Small enough to have come back inline with the prepare response.
            return prep.payload;
        }
        if (prep.code !== CMD_ACK_OK) {
            throw new Error(`device rejected buffer read (code ${prep.code}) - it may have no records, or not support this command`);
        }
        if (prep.payload.length < 5) {
            throw new Error("CMD_PREPARE_BUFFER reply too short to contain a size field");
        }
        const totalSize = prep.payload.readUInt32LE(1);
        if (totalSize === 0) return Buffer.alloc(0);

        const chunks: Buffer[] = [];
        let start = 0;
        while (start < totalSize) {
            const size = Math.min(MAX_CHUNK, totalSize - start);
            const readReq = Buffer.alloc(8);
            readReq.writeInt32LE(start, 0);
            readReq.writeInt32LE(size, 4);
            const resp = await this.sendCommand(CMD_READ_BUFFER, readReq);
            if (resp.code !== CMD_DATA) {
                throw new Error(`expected CMD_DATA reading buffer chunk at ${start}, got code ${resp.code}`);
            }
            chunks.push(resp.payload);
            start += size;
        }
        try {
            await this.sendCommand(CMD_FREE_DATA, Buffer.alloc(0));
        } catch {
            // Non-fatal - the device will reuse/overwrite its internal buffer
            // on the next CMD_PREPARE_BUFFER regardless.
        }
        return Buffer.concat(chunks);
    }

    /** Pulls the full attendance log. Tries the 40-byte record format first
     *  (most common for these OEM devices); falls back to 16-byte if the
     *  buffer length is an exact multiple of 16 instead. */
    async getAttendanceLogs(): Promise<RawZkAttendanceRecord[]> {
        const data = await this.readWithBuffer(CMD_ATTLOG_RRQ, FCT_ATTLOG);
        if (data.length === 0) return [];

        const records: RawZkAttendanceRecord[] = [];
        const recordSize = data.length % 40 === 0 ? 40 : data.length % 16 === 0 ? 16 : 40;

        for (let offset = 0; offset + recordSize <= data.length; offset += recordSize) {
            const rec = data.subarray(offset, offset + recordSize);
            let userId: string;
            let timestamp: number;
            let verifyMode: number;
            if (recordSize === 40) {
                // H(2) uid + 24s user_id + B(1) status + 4s timestamp + B(1) punch/verify + 8s reserved
                userId = rec.subarray(2, 26).toString("latin1").replace(/\0.*$/, "").trim();
                timestamp = rec.readUInt32LE(27);
                verifyMode = rec.readUInt8(31);
            } else {
                // I(4) user_id + 4s timestamp + B status + B punch + 2s reserved + I workcode
                userId = String(rec.readUInt32LE(0));
                timestamp = rec.readUInt32LE(4);
                verifyMode = rec.readUInt8(9);
            }
            if (!userId) continue;
            records.push({ deviceUserId: normalizeCode(userId), punchAt: decodeZkTime(timestamp), verifyMode });
        }
        return records;
    }

    async disconnect(): Promise<void> {
        try {
            await this.sendCommand(CMD_EXIT, Buffer.alloc(0));
        } catch {
            // Best-effort - we're closing the socket regardless.
        }
        this.failAllPending(new Error("disconnected"));
        this.socket?.destroy();
        this.socket = null;
    }
}

/** Poll one PULL_TCP device: connect, pull the attendance log, ingest it
 *  through the same fold/shift pipeline the ADMS push path uses, then
 *  disconnect. Never throws - callers run this on an interval per device
 *  and a single bad poll must not stop the next one. */
export async function pollDevice(deviceId: string): Promise<{ ok: boolean; ingested?: number; error?: string }> {
    const device = await prisma.biometricDevice.findUnique({ where: { id: deviceId } });
    if (!device || device.connectionMode !== "PULL_TCP" || !device.ipAddress) {
        return { ok: false, error: "device not found, not in PULL_TCP mode, or missing an ipAddress" };
    }

    const client = new ZKTecoTcpClient(device.ipAddress, device.port);
    try {
        await client.connect();
        const logs = await client.getAttendanceLogs();
        const events: ParsedPunch[] = logs.map((r) => ({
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
