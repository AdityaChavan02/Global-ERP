// The Tally agent. Runs on the PC that runs Tally; only ever calls OUT to the cloud.
//   node agent.mjs pair <CLOUD_URL> <CODE> [name]   one time: trade the code for a key (saved in agent-config.json)
//   node agent.mjs run                              report in every 30 s: is Tally up, which company is open
// ponytail: key kept in a file next to the agent; move to Windows Credential Manager when the installer is built.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { makeTally } from "./voucher.mjs";
const CFG = new URL("./agent-config.json", import.meta.url), TALLY = process.env.TALLY_URL ?? "http://127.0.0.1:9000", VERSION = "0.2.0";
const [cmd, a1, a2, a3] = process.argv.slice(2);
const post = async (base, path, body, key) => { const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...(key && { Authorization: `Bearer ${key}` }) }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`); return j; };

async function tallyState() { // is Tally answering, and which company is open?
  try {
    const xml = await (await fetch(TALLY, { method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "text/xml" }, body: "<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>AC</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME=\"AC\" ISMODIFY=\"No\"><TYPE>Company</TYPE><NATIVEMETHOD>Name</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>" })).text();
    return { tallyUp: true, companies: [...xml.matchAll(/<COMPANY [^>]*NAME="([^"]+)"/g)].map((m) => m[1]).slice(0, 20) };
  } catch (e) { return { tallyUp: false, companies: [], error: "Tally is not answering on " + TALLY }; }
}

if (cmd === "pair") {
  if (!a1 || !a2) { console.error("usage: node agent.mjs pair <CLOUD_URL> <CODE> [name]"); process.exit(1); }
  const { key } = await post(a1.replace(/\/$/, ""), "/api/tally-agent/pair", { code: a2, name: a3 }).catch((e) => { console.error("could not pair:", e.message); process.exit(1); }); writeFileSync(CFG, JSON.stringify({ cloud: a1.replace(/\/$/, ""), key })); console.log("paired. Now run: node agent.mjs run");
} else if (cmd === "run") {
  if (!existsSync(CFG)) { console.error("not paired yet"); process.exit(1); }
  const { cloud, key } = JSON.parse(readFileSync(CFG, "utf8"));
  for (;;) {
    try {
      const hb = await post(cloud, "/api/tally-agent/heartbeat", { ...(await tallyState()), version: VERSION }, key); console.log(new Date().toISOString(), "reported");
      for (const job of hb.jobs ?? []) { // approved entries: post each once (the key makes a repeat harmless) and report the result
        try { const { guid } = await makeTally(job.company).send(job.spec); await post(cloud, `/api/tally-agent/outbox/${job.id}/result`, { ok: true, guid }, key); console.log("sent", job.spec.key); }
        catch (e) { await post(cloud, `/api/tally-agent/outbox/${job.id}/result`, { ok: false, error: e.message }, key); console.log("failed", job.spec.key, e.message); }
      }
    }
    catch (e) { console.log("could not report:", e.message); if (/not recognised/.test(e.message)) { process.exitCode = 1; break; } } // revoked: stop
    await new Promise((r) => setTimeout(r, 30_000));
  }
} else console.error("use: pair | run");
