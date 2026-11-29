"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.accepted = exports.line = void 0;
/**
 * The office punch agent. The cloud cannot reach the attendance terminal on the office network, so this small program
 * runs on an office PC, reads the terminal and sends new punches to the server's device feed. It needs no database.
 * Re-sending is harmless (the server ignores duplicates) and the terminal keeps its own log, so nothing is queued.
 *
 *   node dist/agent/punchAgent.js <settings file>      (see deploy/cloud/punch-agent.env.example)
 */
const fs_1 = __importDefault(require("fs"));
const zktecoClient_1 = require("./zktecoClient");
// A short re-send covers a batch that was cut off; anything wider makes the server redo work every minute.
const OVERLAP_MS = 30 * 60 * 1000;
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
        everyMs: Math.max(20, Number(process.env.INTERVAL_SEC || 60)) * 1000,
        state: process.env.STATE_FILE || "punch-agent.state.json",
        // Nothing older than this is ever sent, so years of history are not uploaded on the first run.
        startFrom: new Date(process.env.START_FROM || new Date().toISOString()),
    };
}
function lastSent(c) {
    try {
        return new Date(JSON.parse(fs_1.default.readFileSync(c.state, "utf8")).lastPunchAt);
    }
    catch {
        return c.startFrom;
    }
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
async function cycle(c) {
    const client = new zktecoClient_1.ZKTecoTcpClient(c.ip, c.port, c.commKey);
    let logs;
    try {
        await client.connect();
        const serial = await client.getSerialNumber();
        if (serial !== c.serial)
            throw new Error(`terminal says serial ${serial}, settings say ${c.serial}: nothing sent`);
        logs = await client.getAttendanceLogs();
    }
    finally {
        await client.disconnect().catch(() => undefined);
    }
    const from = new Date(Math.max(c.startFrom.getTime(), lastSent(c).getTime() - OVERLAP_MS));
    const fresh = logs.filter((l) => l.punchAt >= from).sort((a, b) => a.punchAt.getTime() - b.punchAt.getTime());
    if (!fresh.length) {
        await send(c, []);
        return;
    }
    for (let i = 0; i < fresh.length; i += BATCH) {
        const part = fresh.slice(i, i + BATCH);
        await send(c, part);
        fs_1.default.writeFileSync(c.state, JSON.stringify({ lastPunchAt: part[part.length - 1].punchAt.toISOString() }));
    }
    console.log(`${new Date().toISOString()} sent ${fresh.length} punches`);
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
