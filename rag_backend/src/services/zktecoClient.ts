import net from "node:net";

/**
 * The ZKTeco / eSSL TCP protocol, with no database: used by the server's poller and by the small agent that runs in
 * the office when the server is in the cloud (src/agent/punchAgent.ts).
 */
export const normalizeCode = (s: string): string => (s ?? "").replace(/\s+/g, "").toUpperCase();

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
const CMD_PREPARE_DATA = 1500;
const CMD_ATTLOG_RRQ = 13;
const CMD_USERTEMP_RRQ = 9;
const CMD_SET_USER = 8;
const CMD_REFRESHDATA = 1013;
const CMD_ENABLEDEVICE = 1002;
const CMD_DISABLEDEVICE = 1003;
const CMD_DELETE_USER = 18;
const CMD_GET_TIME = 201;
const CMD_SET_TIME = 202;
const FCT_USER = 5;
const CMD_AUTH = 1102;
const CMD_OPTIONS_RRQ = 11;
const CMD_GET_FREE_SIZES = 50;
/** Attendance-log function code. pyzk passes 0 for the attendance log; the
 *  MB160 firmware refuses 1 with "code 4989" (found 2026-10-14). */
const FCT_ATTLOG = 0;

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

/** The 4-byte comm-key token sent in CMD_AUTH. A transcription of pyzk's
 *  make_commkey(key, session_id, ticks=50) (zk/base.py in github.com/
 *  fananimi/pyzk, read directly from the source, not from memory). Every
 *  step packs little-endian, as the device expects. Exported for the unit
 *  test, which pins one hand-computed vector. */
export function makeCommKey(key: number, sessionId: number, ticks = 50): Buffer {
    let k = 0;
    for (let i = 0; i < 32; i++) k = ((k << 1) | ((key >>> i) & 1)) >>> 0;
    k = (k + sessionId) >>> 0;
    let b = [k & 0xff, (k >>> 8) & 0xff, (k >>> 16) & 0xff, (k >>> 24) & 0xff];
    b = [b[0] ^ 0x5a, b[1] ^ 0x4b, b[2] ^ 0x53, b[3] ^ 0x4f]; // 'Z' 'K' 'S' 'O'
    const h0 = b[0] | (b[1] << 8);
    const h1 = b[2] | (b[3] << 8);
    b = [h1 & 0xff, (h1 >>> 8) & 0xff, h0 & 0xff, (h0 >>> 8) & 0xff]; // pack('HH', k[1], k[0])
    const B = 0xff & ticks;
    return Buffer.from([b[0] ^ B, b[1] ^ B, B, b[3] ^ B]);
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

export interface RawZkUser {
    deviceUserId: string;
    name: string;
    privilege: number;
    cardNo: number;
}

export class ZKTecoTcpClient {
    private socket: net.Socket | null = null;
    private recvBuffer = Buffer.alloc(0);
    private pendingReads: Array<{ need: number; resolve: (b: Buffer) => void; reject: (e: Error) => void }> = [];
    private sessionId = 0;
    private replyId = USHRT_MAX - 1;

    constructor(private host: string, private port: number, private commKey = 0, private timeoutMs = 8000) {}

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
            // The device asks for its comm key before it serves any data. An
            // unset device still asks, and its key is 0 (pyzk's default), so
            // this same handshake covers both cases. Verified against the
            // MB160 on 2026-10-14: key 0 is accepted and the serial reads back.
            const auth = await this.sendCommand(CMD_AUTH, makeCommKey(this.commKey, sessionId));
            if (auth.code !== CMD_ACK_OK) {
                throw new Error("device rejected the comm key - check the Comm Key on the HR device record matches the device");
            }
            return;
        }
        if (code !== CMD_ACK_OK) {
            throw new Error(`unexpected CMD_CONNECT response code ${code}`);
        }
    }

    /** The device's own serial number (CMD_OPTIONS_RRQ "~SerialNumber", as pyzk
     *  does). Used as an identity check: punches are keyed by serial, so a
     *  mismatch must stop ingestion rather than file punches under the wrong
     *  device. */
    async getSerialNumber(): Promise<string | null> {
        const { code, payload } = await this.sendCommand(CMD_OPTIONS_RRQ, Buffer.from("~SerialNumber\0", "latin1"));
        if (code !== CMD_ACK_OK) return null;
        const m = /~SerialNumber=([^\0]*)/.exec(payload.toString("latin1"));
        return m ? m[1].trim() || null : null;
    }

    /** How many attendance records the terminal holds (CMD_GET_FREE_SIZES, the ninth number, as pyzk reads it).
     *  Verified against the MB160 on 2026-11-29: it matches the full log and takes about 35 ms. */
    async getRecordCount(): Promise<number | null> {
        const { code, payload } = await this.sendCommand(CMD_GET_FREE_SIZES, Buffer.alloc(0));
        return code === CMD_ACK_OK && payload.length >= 36 ? payload.readInt32LE(32) : null;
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
        return this.readReply();
    }

    /** Read one TCP-wrapped reply without sending anything (used while the
     *  device streams a chunk as a series of packets). */
    private async readReply(): Promise<{ code: number; sessionId: number; replyId: number; payload: Buffer }> {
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

    /** One chunk of a buffered read. The device answers CMD_READ_BUFFER either
     *  with a single CMD_DATA packet, or with CMD_PREPARE_DATA followed by a
     *  stream of CMD_DATA packets that ends with CMD_ACK_OK (pyzk's
     *  __recieve_chunk). Reading only one reply here silently truncates big logs. */
    private async readChunk(start: number, size: number): Promise<Buffer> {
        const readReq = Buffer.alloc(8);
        readReq.writeInt32LE(start, 0);
        readReq.writeInt32LE(size, 4);
        const first = await this.sendCommand(CMD_READ_BUFFER, readReq);
        let data: Buffer;
        if (first.code === CMD_DATA) {
            data = first.payload;
        } else if (first.code === CMD_PREPARE_DATA) {
            const parts: Buffer[] = [];
            for (;;) {
                const p = await this.readReply();
                if (p.code === CMD_DATA) parts.push(p.payload);
                else if (p.code === CMD_ACK_OK) break;
                else throw new Error(`unexpected packet code ${p.code} streaming buffer chunk at ${start}`);
            }
            data = Buffer.concat(parts);
        } else {
            throw new Error(`unexpected reply code ${first.code} reading buffer chunk at ${start}`);
        }
        if (data.length !== size) {
            throw new Error(`buffer chunk at ${start} returned ${data.length} of ${size} bytes`);
        }
        return data;
    }

    /**
     * The buffered read used for the attendance log, as pyzk does it: a
     * prepare request with fct 0 and ext 0 (the values pyzk passes for the
     * attendance log; fct 1 is refused by this firmware), then the size from
     * the prepare reply and the data in chunks. The returned buffer starts
     * with a 4-byte total size, followed by the records.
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
            chunks.push(await this.readChunk(start, size));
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
        const buffer = await this.readWithBuffer(CMD_ATTLOG_RRQ, FCT_ATTLOG);
        // The first 4 bytes are the buffer's total size; the records follow.
        const data = buffer.length >= 4 ? buffer.subarray(4) : Buffer.alloc(0);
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

    /** The people on the terminal as raw records, so a change can keep every other field exactly as it was. */
    private async getUserRecords(): Promise<{ size: 72 | 28; records: Buffer[] }> {
        const buffer = await this.readWithBuffer(CMD_USERTEMP_RRQ, FCT_USER);
        const data = buffer.length >= 4 ? buffer.subarray(4) : Buffer.alloc(0);
        const size = data.length % 72 === 0 ? 72 : data.length % 28 === 0 ? 28 : 72;
        const records: Buffer[] = [];
        for (let o = 0; o + size <= data.length; o += size) records.push(Buffer.from(data.subarray(o, o + size)));
        return { size, records };
    }

    private static parseUser(r: Buffer, size: 72 | 28) {
        const text = (b: Buffer) => b.toString("utf8").replace(/\u0000[\s\S]*$/, "").trim();
        return size === 72
            ? { id: text(r.subarray(48, 72)) || String(r.readUInt16LE(0)), name: text(r.subarray(11, 35)), pri: r.readUInt8(2), card: r.readUInt32LE(35) }
            : { id: String(r.readUInt32LE(24)), name: text(r.subarray(8, 16)), pri: r.readUInt8(2), card: r.readUInt32LE(16) };
    }

    /** The people enrolled on the terminal, with the names held there (72-byte records, or 28-byte on older firmware). */
    async getUsers(): Promise<RawZkUser[]> {
        const { size, records } = await this.getUserRecords();
        const users: RawZkUser[] = [];
        for (const r of records) {
            const user = ZKTecoTcpClient.parseUser(r, size);
            if (user.id) users.push({ deviceUserId: normalizeCode(user.id), name: user.name, privilege: user.pri, cardNo: user.card });
        }
        return users;
    }

    /**
     * Change one person's name, or add a person. A rename copies the person's own record and changes only the name, so
     * privilege, card and the rest stay. The terminal is switched off while it is written and always switched on again.
     * Nothing is deleted, and no fingerprint or face data is read or written. The name is read back to be sure.
     */
    async setUserName(code: string, name: string, mode: "RENAME" | "ADD"): Promise<void> {
        const { size, records } = await this.getUserRecords();
        const nameBytes = Buffer.from(name, "utf8");
        const room = size === 72 ? 24 : 8;
        if (nameBytes.length > room) throw new Error(`this terminal keeps only ${room} bytes of name; shorten it`);
        const existing = records.find((r) => normalizeCode(ZKTecoTcpClient.parseUser(r, size).id) === code);
        let rec: Buffer;
        if (mode === "RENAME") {
            if (!existing) throw new Error("that person is not on the terminal");
            rec = Buffer.from(existing);
        } else {
            if (existing) throw new Error("that code is already on the terminal");
            const used = records.map((r) => r.readUInt16LE(0));
            const uid = (used.length ? Math.max(...used) : 0) + 1;
            if (uid > 65000) throw new Error("the terminal has no free place");
            rec = Buffer.alloc(size);
            rec.writeUInt16LE(uid, 0);
            rec.writeUInt8(0, 2);
            if (size === 72) { rec.write(code, 48, 24, "utf8"); rec.writeUInt8(1, 40); } else rec.writeUInt32LE(Number(code), 24);
        }
        const at = size === 72 ? 11 : 8;
        rec.fill(0, at, at + room);
        nameBytes.copy(rec, at);
        const must = async (command: number, payload: Buffer, what: string) => {
            const r = await this.sendCommand(command, payload);
            if (r.code !== CMD_ACK_OK) throw new Error(`the terminal refused to ${what} (code ${r.code})`);
        };
        await must(CMD_DISABLEDEVICE, Buffer.alloc(0), "pause");
        try {
            await must(CMD_SET_USER, rec, "save the person");
            await must(CMD_REFRESHDATA, Buffer.alloc(0), "refresh");
        } finally {
            await this.sendCommand(CMD_ENABLEDEVICE, Buffer.alloc(0)).catch(() => undefined);
        }
        const after = await this.getUsers();
        const back = after.find((u) => u.deviceUserId === code);
        if (!back || back.name !== name) throw new Error("the terminal did not keep the name");
    }

    private async must(command: number, payload: Buffer, what: string): Promise<void> {
        const r = await this.sendCommand(command, payload);
        if (r.code !== CMD_ACK_OK) throw new Error(`the terminal refused to ${what} (code ${r.code})`);
    }

    /** Run a change with the terminal switched off, and always switch it on again. */
    private async paused(what: () => Promise<void>): Promise<void> {
        await this.must(CMD_DISABLEDEVICE, Buffer.alloc(0), "pause");
        try {
            await what();
            await this.must(CMD_REFRESHDATA, Buffer.alloc(0), "refresh");
        } finally {
            await this.sendCommand(CMD_ENABLEDEVICE, Buffer.alloc(0)).catch(() => undefined);
        }
    }

    /** Change one person's privilege level or card number. The rest of their record stays exactly as it was. */
    async setUserField(code: string, field: "privilege" | "card", value: number): Promise<void> {
        const { size, records } = await this.getUserRecords();
        const existing = records.find((r) => normalizeCode(ZKTecoTcpClient.parseUser(r, size).id) === code);
        if (!existing) throw new Error("that person is not on the terminal");
        const rec = Buffer.from(existing);
        if (field === "privilege") rec.writeUInt8(value, 2);
        else rec.writeUInt32LE(value, size === 72 ? 35 : 16);
        await this.paused(() => this.must(CMD_SET_USER, rec, "save the person"));
        const back = (await this.getUsers()).find((u) => u.deviceUserId === code);
        if (!back || (field === "privilege" ? back.privilege !== value : back.cardNo !== value)) throw new Error(`the terminal did not keep the ${field === "card" ? "card number" : "privilege"}`);
    }

    /**
     * Remove one person from the terminal only. Their fingerprints and face on the terminal go with them; nothing in the
     * product (employee, punches, attendance) is touched. Read back to be sure they are gone.
     */
    async deleteUser(code: string): Promise<void> {
        const { size, records } = await this.getUserRecords();
        const existing = records.find((r) => normalizeCode(ZKTecoTcpClient.parseUser(r, size).id) === code);
        if (!existing) return;
        const uid = Buffer.alloc(2);
        uid.writeUInt16LE(existing.readUInt16LE(0), 0);
        await this.paused(() => this.must(CMD_DELETE_USER, uid, "delete the person"));
        if ((await this.getUsers()).some((u) => u.deviceUserId === code)) throw new Error("the terminal still has that person");
    }

    /** Set the terminal clock to India time right now (the office PC's own zone does not matter). Returns the seconds it was out. */
    async setClock(now: Date = new Date()): Promise<number> {
        const t = new Date(now.getTime() + 5.5 * 3_600_000);
        const enc = (((t.getUTCFullYear() % 100) * 12 * 31 + t.getUTCMonth() * 31 + t.getUTCDate() - 1) * 86400) + (t.getUTCHours() * 60 + t.getUTCMinutes()) * 60 + t.getUTCSeconds();
        const was = await this.getClock().catch(() => null);
        const payload = Buffer.alloc(4);
        payload.writeUInt32LE(enc >>> 0, 0);
        await this.must(CMD_SET_TIME, payload, "set the clock");
        const back = await this.getClock();
        if (Math.abs(back.getTime() - t.getTime()) > 90_000) throw new Error("the terminal did not keep the time");
        return was ? Math.round((t.getTime() - was.getTime()) / 1000) : 0;
    }

    /** The terminal's clock as an instant whose UTC fields read India time (compare with now + 5.5 h). */
    async getClock(): Promise<Date> {
        const r = await this.sendCommand(CMD_GET_TIME, Buffer.alloc(0));
        if (r.code !== CMD_ACK_OK || !r.payload || r.payload.length < 4) throw new Error("could not read the terminal clock");
        let n = r.payload.readUInt32LE(0);
        const second = n % 60; n = Math.floor(n / 60);
        const minute = n % 60; n = Math.floor(n / 60);
        const hour = n % 24; n = Math.floor(n / 24);
        const day = (n % 31) + 1; n = Math.floor(n / 31);
        const month = n % 12; n = Math.floor(n / 12);
        return new Date(Date.UTC(2000 + n, month, day, hour, minute, second));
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

