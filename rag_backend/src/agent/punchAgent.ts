/**
 * The office punch agent. The cloud cannot reach the attendance terminal on the office network, so this small program
 * runs on an office PC, reads the terminal and sends new punches to the server's device feed. It needs no database.
 * Re-sending is harmless (the server ignores duplicates) and the terminal keeps its own log, so nothing is queued.
 *
 *   node dist/agent/punchAgent.js <settings file>      (see deploy/cloud/punch-agent.env.example)
 */
import fs from "fs";
import { ZKTecoTcpClient, type RawZkAttendanceRecord, type RawZkUser } from "../services/zktecoClient";

const BATCH = 100;

const two = (n: number) => String(n).padStart(2, "0");
// The terminal's clock and this PC are both on India time, and so is the server.
export const line = (r: RawZkAttendanceRecord): string => {
    const t = r.punchAt;
    return `${r.deviceUserId}\t${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}:${two(t.getMinutes())}:${two(t.getSeconds())}\t0\t${r.verifyMode}`;
};
/** The server answers "OK: n" when it stored the batch. A plain "OK" means the key was not accepted. */
export const accepted = (status: number, body: string): boolean => status === 200 && body.startsWith("OK: ");

function settings(file: string | undefined) {
    if (file) {
        for (const row of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
            const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(row);
            if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
        }
    }
    const need = (name: string): string => {
        const v = process.env[name];
        if (!v) throw new Error(`${name} is not set`);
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
type Settings = ReturnType<typeof settings>;

async function send(c: Settings, rows: RawZkAttendanceRecord[]): Promise<void> {
    const res = await fetch(`${c.api}/iclock/cdata?SN=${encodeURIComponent(c.serial)}&table=ATTLOG`, {
        method: "POST",
        headers: { "content-type": "text/plain", "x-adms-key": c.key },
        body: rows.map(line).join("\n"),
        signal: AbortSignal.timeout(60_000),
    });
    const body = await res.text();
    // An empty batch is only a sign of life; the server answers "OK: 0".
    if (!accepted(res.status, body)) throw new Error(`server did not accept the batch (${res.status} ${body.slice(0, 40)})`);
}

async function sendUsers(c: Settings, users: RawZkUser[]): Promise<void> {
    const body = users.map((u) => `USER PIN=${u.deviceUserId}\tName=${u.name}\tPri=${u.privilege}\tCard=${u.cardNo}`).join("\n");
    const res = await fetch(`${c.api}/iclock/cdata?SN=${encodeURIComponent(c.serial)}&table=USERINFO`, {
        method: "POST",
        headers: { "content-type": "text/plain", "x-adms-key": c.key },
        body,
        signal: AbortSignal.timeout(60_000),
    });
    if (res.status !== 200) throw new Error(`server did not accept the people list (${res.status})`);
}

// Asking the terminal how many records it holds takes a fraction of a second; downloading them all takes about eight.
// So the count is asked often and the log is read only when it changed (and now and then regardless, to be safe).
const FULL_READ_MS = 60 * 60_000;
// A sign of life, so a silent terminal is noticed (it counts as silent after 45 minutes).
const HEARTBEAT_MS = 10 * 60_000;
let seenCount: number | null = null;
let readAt = 0;
let toldAt = 0;
// The names held on the terminal are sent now and then, so people appear by name before they have a profile.
const USERS_EVERY_MS = 6 * 60 * 60_000;
let usersAt = 0;

type Job = { id: string; kind: "RENAME" | "ADD" | "SET_PRIVILEGE" | "SET_CARD" | "DELETE" | "SET_CLOCK"; code: string; name: string; value?: string | null };
const headers = (c: Settings) => ({ "content-type": "text/plain", "x-adms-key": c.key });

/** People changes asked for in the product. Each is done on the terminal, then the server is told how it went. */
async function doJobs(c: Settings, client: ZKTecoTcpClient): Promise<number> {
    const res = await fetch(`${c.api}/iclock/commands?SN=${encodeURIComponent(c.serial)}`, { headers: headers(c), signal: AbortSignal.timeout(30_000) });
    if (res.status !== 200) return 0;
    const jobs = ((await res.json()) as { commands?: Job[] }).commands ?? [];
    for (const j of jobs) {
        let error: string | null = null;
        try {
            if (j.kind === "RENAME" || j.kind === "ADD") await client.setUserName(j.code, j.name, j.kind);
            else if (j.kind === "SET_PRIVILEGE") await client.setUserField(j.code, "privilege", Number(j.value));
            else if (j.kind === "SET_CARD") await client.setUserField(j.code, "card", Number(j.value));
            else if (j.kind === "DELETE") await client.deleteUser(j.code);
            else if (j.kind === "SET_CLOCK") await client.setClock();
            else throw new Error(`this agent does not know how to ${j.kind}; update it`);
        } catch (e) { error = e instanceof Error ? e.message : String(e); }
        await fetch(`${c.api}/iclock/commands/result?SN=${encodeURIComponent(c.serial)}`, {
            method: "POST", headers: headers(c), body: JSON.stringify({ id: j.id, ok: !error, error }), signal: AbortSignal.timeout(30_000),
        });
        console.log(`${new Date().toISOString()} ${j.kind} ${j.code}: ${error ?? "done"}`);
    }
    return jobs.length;
}

async function cycle(c: Settings): Promise<void> {
    const client = new ZKTecoTcpClient(c.ip, c.port, c.commKey);
    let logs: RawZkAttendanceRecord[] | null = null;
    let count: number | null = null;
    let users: RawZkUser[] | null = null;
    try {
        await client.connect();
        const serial = await client.getSerialNumber();
        if (serial !== c.serial) throw new Error(`terminal says serial ${serial}, settings say ${c.serial}: nothing sent`);
        const changed = await doJobs(c, client).catch((e) => { console.error(`${new Date().toISOString()} people changes: ${e instanceof Error ? e.message : e}`); return 0; });
        if (changed) usersAt = 0;
        count = await client.getRecordCount();
        if (count === null || count !== seenCount || Date.now() - readAt >= FULL_READ_MS) logs = await client.getAttendanceLogs();
        if (Date.now() - usersAt >= USERS_EVERY_MS) {
            try { users = await client.getUsers(); } catch (e) { console.error(`${new Date().toISOString()} could not read the terminal's people: ${e instanceof Error ? e.message : e}`); usersAt = Date.now() - USERS_EVERY_MS + 10 * 60_000; }
        }
    } finally {
        await client.disconnect().catch(() => undefined);
    }
    if (users && users.length) { await sendUsers(c, users); usersAt = Date.now(); console.log(`${new Date().toISOString()} sent ${users.length} people with names`); }
    if (!logs) {
        if (Date.now() - toldAt >= HEARTBEAT_MS) { await send(c, []); toldAt = Date.now(); }
        return;
    }
    const fresh = newRecords(logs, readState(c), c.startFrom);
    for (let i = 0; i < fresh.length; i += BATCH) await send(c, fresh.slice(i, i + BATCH));
    if (!fresh.length && Date.now() - toldAt >= HEARTBEAT_MS) await send(c, []);
    // Only now are these records dealt with: had sending failed, the next round sends them again.
    const newest = logs.reduce((max, l) => Math.max(max, l.punchAt.getTime()), 0);
    fs.writeFileSync(c.state, JSON.stringify({ sent: logs.length, lastPunchAt: new Date(newest || Date.now()).toISOString() }));
    seenCount = count;
    readAt = Date.now();
    if (fresh.length) { toldAt = Date.now(); console.log(`${new Date().toISOString()} sent ${fresh.length} new punches`); }
}

type State = { sent?: number; lastPunchAt?: string };
function readState(c: Settings): State {
    try { return JSON.parse(fs.readFileSync(c.state, "utf8")) as State; } catch { return {}; }
}

/**
 * Only what has never been sent. The terminal adds to the end of its log, so everything after the number already sent
 * is new, whatever its clock says. Without that number (first run) or after the log was cleared on the terminal, the
 * time of the last punch sent is used instead.
 */
export function newRecords<T extends { punchAt: Date }>(logs: T[], state: State, startFrom: Date): T[] {
    if (state.sent !== undefined && state.sent <= logs.length) return logs.slice(state.sent).filter((l) => l.punchAt >= startFrom);
    const after = state.lastPunchAt ? new Date(state.lastPunchAt) : null;
    return logs.filter((l) => l.punchAt >= startFrom && (!after || l.punchAt > after));
}

let statusAt = 0;
/** Tells the server why the terminal cannot be read, so HR sees the reason instead of just silence. */
async function reportStatus(c: Settings, e: unknown): Promise<void> {
    if (Date.now() - statusAt < 10 * 60_000) return;
    statusAt = Date.now();
    const m = e instanceof Error ? e.message : String(e);
    const why = /timed out|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/i.test(m)
        ? "The office PC is on, but the terminal does not answer (no reply at all): the terminal is off or its network cable, Wi-Fi or switch is down."
        : /ECONNREFUSED/i.test(m) ? "The office PC reaches the terminal's address, but the terminal refuses the connection: it may be restarting or busy."
        : /serial/i.test(m) ? `The terminal answered with a different serial number. ${m}` : `The office PC cannot read the terminal: ${m}`;
    await fetch(`${c.api}/iclock/cdata?SN=${encodeURIComponent(c.serial)}&table=AGENTSTATUS`, { method: "POST", headers: { "content-type": "text/plain", "x-adms-key": c.key }, body: why, signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
}

async function run(): Promise<void> {
    const c = settings(process.argv[2]);
    console.log(`punch agent: terminal ${c.ip}:${c.port} to ${c.api}, every ${c.everyMs / 1000}s`);
    for (;;) {
        try { await cycle(c); } catch (e) { console.error(`${new Date().toISOString()} ${e instanceof Error ? e.message : e}`); await reportStatus(c, e); }
        await new Promise((r) => setTimeout(r, c.everyMs));
    }
}

if (require.main === module) void run().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(2); });
