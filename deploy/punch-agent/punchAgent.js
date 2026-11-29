"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.accepted = exports.line = void 0;
exports.newRecords = newRecords;
/**
 * The office punch agent. The cloud cannot reach the attendance terminal on the office network, so this small program
 * runs on an office PC, reads the terminal and sends new punches to the server's device feed. It needs no database.
 * Re-sending is harmless (the server ignores duplicates) and the terminal keeps its own log, so nothing is queued.
 *
 *   node dist/agent/punchAgent.js <settings file>      (see deploy/cloud/punch-agent.env.example)
 */
const fs_1 = __importDefault(require("fs"));
const zktecoClient_1 = require("./zktecoClient");
const BATCH = 100;
const two = (n) => String(n).padStart(2, "0");
// The terminal's clock and this PC are both on India time, and so is the server.
const line = (r) => {
    const t = r.punchAt;
    return `${r.deviceUserId}\t${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}:${two(t.getMinutes())}:${two(t.getSeconds())}\t0\t${r.verifyMode}`;
};
exports.line = line;
/** The server answers "OK: n" when it stored the batch. A plain "OK" means the key was not accepted. */
const accepted = (status, body) => status === 200 && body.startsWith("OK: ");
exports.accepted = accepted;
function settings(file) {
    if (file) {
        for (const row of fs_1.default.readFileSync(file, "utf8").split(/\r?\n/)) {
            const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(row);
            if (m && !process.env[m[1]])
                process.env[m[1]] = m[2];
        }
    }
    const need = (name) => {
        const v = process.env[name];
        if (!v)
            throw new Error(`${name} is not set`);
        return v;
    };
    return {
        ip: need("DEVICE_IP"),
        port: Number(process.env.DEVICE_PORT || 4370),
        commKey: Number(process.env.DEVICE_COMM_KEY || 0),
        serial: need("DEVICE_SERIAL"),
        api: need("API_URL").replace(/\/+$/, ""),
        key: need("ESSL_ADMS_KEY"),
        everyMs: Math.max(3, Number(process.env.INTERVAL_SEC || 5)) * 1000,
        state: process.env.STATE_FILE || "punch-agent.state.json",
        // Nothing older than this is ever sent, so years of history are not uploaded on the first run.
        startFrom: new Date(process.env.START_FROM || new Date().toISOString()),
    };
}
async function send(c, rows) {
    const res = await fetch(`${c.api}/iclock/cdata?SN=${encodeURIComponent(c.serial)}&table=ATTLOG`, {
        method: "POST",
        headers: { "content-type": "text/plain", "x-adms-key": c.key },
        body: rows.map(exports.line).join("\n"),
        signal: AbortSignal.timeout(60000),
    });
    const body = await res.text();
    // An empty batch is only a sign of life; the server answers "OK: 0".
    if (!(0, exports.accepted)(res.status, body))
        throw new Error(`server did not accept the batch (${res.status} ${body.slice(0, 40)})`);
}
// Asking the terminal how many records it holds takes a fraction of a second; downloading them all takes about eight.
// So the count is asked often and the log is read only when it changed (and now and then regardless, to be safe).
const FULL_READ_MS = 60 * 60000;
// A sign of life, so a silent terminal is noticed (it counts as silent after 45 minutes).
const HEARTBEAT_MS = 10 * 60000;
let seenCount = null;
let readAt = 0;
let toldAt = 0;
async function cycle(c) {
    const client = new zktecoClient_1.ZKTecoTcpClient(c.ip, c.port, c.commKey);
    let logs = null;
    let count = null;
    try {
        await client.connect();
        const serial = await client.getSerialNumber();
        if (serial !== c.serial)
            throw new Error(`terminal says serial ${serial}, settings say ${c.serial}: nothing sent`);
        count = await client.getRecordCount();
        if (count === null || count !== seenCount || Date.now() - readAt >= FULL_READ_MS)
            logs = await client.getAttendanceLogs();
    }
    finally {
        await client.disconnect().catch(() => undefined);
    }
    if (!logs) {
        if (Date.now() - toldAt >= HEARTBEAT_MS) {
            await send(c, []);
            toldAt = Date.now();
        }
        return;
    }
    const fresh = newRecords(logs, readState(c), c.startFrom);
    for (let i = 0; i < fresh.length; i += BATCH)
        await send(c, fresh.slice(i, i + BATCH));
    if (!fresh.length && Date.now() - toldAt >= HEARTBEAT_MS)
        await send(c, []);
    // Only now are these records dealt with: had sending failed, the next round sends them again.
    const newest = logs.reduce((max, l) => Math.max(max, l.punchAt.getTime()), 0);
    fs_1.default.writeFileSync(c.state, JSON.stringify({ sent: logs.length, lastPunchAt: new Date(newest || Date.now()).toISOString() }));
    seenCount = count;
    readAt = Date.now();
    if (fresh.length) {
        toldAt = Date.now();
        console.log(`${new Date().toISOString()} sent ${fresh.length} new punches`);
    }
}
function readState(c) {
    try {
        return JSON.parse(fs_1.default.readFileSync(c.state, "utf8"));
    }
    catch {
        return {};
    }
}
/**
 * Only what has never been sent. The terminal adds to the end of its log, so everything after the number already sent
 * is new, whatever its clock says. Without that number (first run) or after the log was cleared on the terminal, the
 * time of the last punch sent is used instead.
 */
function newRecords(logs, state, startFrom) {
    if (state.sent !== undefined && state.sent <= logs.length)
        return logs.slice(state.sent).filter((l) => l.punchAt >= startFrom);
    const after = state.lastPunchAt ? new Date(state.lastPunchAt) : null;
    return logs.filter((l) => l.punchAt >= startFrom && (!after || l.punchAt > after));
}
async function run() {
    const c = settings(process.argv[2]);
    console.log(`punch agent: terminal ${c.ip}:${c.port} to ${c.api}, every ${c.everyMs / 1000}s`);
    for (;;) {
        try {
            await cycle(c);
        }
        catch (e) {
            console.error(`${new Date().toISOString()} ${e instanceof Error ? e.message : e}`);
        }
        await new Promise((r) => setTimeout(r, c.everyMs));
    }
}
if (require.main === module)
    void run().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(2); });
