// Pull a TallyPrime company into the Postgres staging mirror (schema.sql). Re-running only changes what changed.
// Usage: node backfill.mjs "<company>" [--from=2025-04-01] [--to=2027-03-31] [--only=Ledger,Voucher]
// Env: TALLY_URL (default http://127.0.0.1:9000), TALLY_PG (default local test DB, port in .pgport).
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
const { Client } = createRequire(import.meta.url)("../rag_backend/node_modules/pg");
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? "").slice(k.length + 3) || d;
const COMPANY = process.argv[2]; if (!COMPANY || COMPANY.startsWith("--")) { console.error('usage: node backfill.mjs "<company>"'); process.exit(1); }
const URL = process.env.TALLY_URL ?? "http://127.0.0.1:9000";
const PG = process.env.TALLY_PG ?? `postgres://postgres@127.0.0.1:${existsSync(".pgport") ? readFileSync(".pgport", "utf8").trim() : 5432}/tally`;
const CLOUD = process.argv.includes("--cloud"); // send to the cloud through the paired agent instead of the local database
const FROM = arg("from", "2025-04-01"), TO = arg("to", "2027-03-31"), ONLY = arg("only", "").split(",").filter(Boolean);
// masters: whole object. A wildcard fetch on Company can hang Tally, so Company is never fetched this way.
const MASTERS = ["Group", "Ledger", "StockGroup", "StockCategory", "StockItem", "Unit", "Godown", "CostCategory", "CostCentre", "Currency", "VoucherType", "Budget"];
const VOUCHER_METHODS = "GUID, AlterID, MasterID, Date, VoucherTypeName, VoucherNumber, PartyLedgerName, Reference, Narration, IsCancelled, IsOptional, AllLedgerEntries.*, AllInventoryEntries.*, LedgerEntries.*, InventoryEntries.*";

// tiny XML -> JSON. Repeated tags become arrays; an element with only text becomes a string.
const ent = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
function parse(xml) {
  const root = { c: {} }, stack = [root], re = /<([A-Za-z0-9_.]+)((?:\s[^>]*?)?)(\/?)>|<\/([A-Za-z0-9_.]+)>|([^<]+)/g; let m;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1];
    if (m[1]) { const n = { c: {}, a: m[2].trim() ? Object.fromEntries([...m[2].matchAll(/([A-Za-z0-9_:.]+)="([^"]*)"/g)].map((a) => [a[1], ent(a[2])])) : undefined, t: "" }; (top.c[m[1]] ??= []).push(n); if (!m[3]) stack.push(n); }
    else if (m[4]) stack.pop();
    else top.t = (top.t ?? "") + m[5];
  }
  const j = (n) => { const k = Object.keys(n.c); if (!k.length) return n.a ? { ...n.a, _: ent((n.t ?? "").trim()) } : ent((n.t ?? "").trim()); const o = { ...(n.a ?? {}) }; for (const key of k) { const v = n.c[key].map(j); o[key] = v.length === 1 ? v[0] : v; } return o; };
  return j(root);
}
// Tally can drop a connection while it is busy; try three times, waiting a little longer each time, before giving up.
const post = async (xml) => {
  for (let i = 1; ; i++) {
    try { const r = await fetch(URL, { method: "POST", headers: { "Content-Type": "text/xml" }, body: xml }); return (await r.text()).replace(/&#4;/g, ""); }
    catch (e) { if (i === 3) throw e; await new Promise((r) => setTimeout(r, 4000 * i)); }
  }
};
const req = (type, methods, from, to) => `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>BF</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${COMPANY}</SVCURRENTCOMPANY>${from ? `<SVFROMDATE TYPE="Date">${from}</SVFROMDATE><SVTODATE TYPE="Date">${to}</SVTODATE>` : ""}</STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="BF" ISMODIFY="No"><TYPE>${type}</TYPE><NATIVEMETHOD>${methods}</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
const pgDate = (s) => (/^\d{8}$/.test(s ?? "") ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : null);
const text = (v) => (v && typeof v === "object" ? v._ ?? "" : v ?? "");

const db = new Client({ connectionString: PG }); if (!CLOUD) await db.connect();
const cfg = CLOUD ? JSON.parse(readFileSync(new globalThis.URL("./agent-config.json", import.meta.url), "utf8")) : null;
async function toCloud(kind, rows, from, to) { // chunks of 40; the last one carries final:true so the cloud can mark what Tally deleted
  const stamp = new Date().toISOString(); let deleted = 0, n = 0;
  for (let i = 0; i < Math.max(rows.length, 1); i += 40) {
    const final = i + 40 >= rows.length, r = await fetch(cfg.cloud + "/api/tally-agent/records", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` }, body: JSON.stringify({ company: COMPANY, kind, stamp, rows: rows.slice(i, i + 40), final, from: pgDate(from), to: pgDate(to) }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? `cloud HTTP ${r.status}`); deleted += j.deleted ?? 0; n += j.received ?? 0;
  }
  console.log(`${kind.padEnd(14)} ${from ? `${from}-${to}` : "all".padEnd(17)} sent ${String(n).padStart(5)} deleted ${deleted}`);
}
async function sync(kind, xml, from, to) {
  const started = new Date(), run = CLOUD ? 0 : (await db.query("insert into tally.sync_run(company,kind,window_from,window_to,started_at) values($1,$2,$3,$4,$5) returning id", [COMPANY, kind, pgDate(from), pgDate(to), started])).rows[0].id;
  try {
    const doc = parse(await post(xml)), objs = [];
    for (const tag of Object.keys(doc.ENVELOPE?.BODY?.DATA?.COLLECTION ?? {})) { /* shape guard */ }
    const col = doc.ENVELOPE?.BODY?.DATA?.COLLECTION ?? {};
    const list = col[kind.toUpperCase()] ?? col[Object.keys(col).find((k) => k.toUpperCase() === kind.toUpperCase())] ?? [];
    for (const o of [].concat(list)) objs.push(o);
    const rows = objs.map((o) => { const guid = text(o.GUID); const { _: _t, ...rest } = typeof o === "object" ? o : {}; const body = JSON.stringify(rest); return { guid, alter: +text(o.ALTERID) || null, master: +text(o.MASTERID) || null, name: text(o.NAME) || o.NAME || text(o.VOUCHERNUMBER) || null, date: pgDate(text(o.DATE)), hash: createHash("sha256").update(body).digest("hex"), body }; }).filter((r) => r.guid);
    if (CLOUD) return await toCloud(kind, rows, from, to);
    let fetched = 0;
    for (let i = 0; i < rows.length; i += 300) {
      const ch = rows.slice(i, i + 300), p = [COMPANY, kind, started]; const vals = ch.map((r, k) => { const b = 3 + k * 7; p.push(r.guid, r.alter, r.master, r.name, r.date, r.hash, r.body); return `($1,$2,$${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5}::date,$${b + 6},$${b + 7}::jsonb,$3,$3,$3)`; }).join(",");
      await db.query(`insert into tally.record(company,kind,guid,alter_id,master_id,name,voucher_date,hash,payload,first_seen,last_seen,changed_at) values ${vals}
        on conflict (company,kind,guid) do update set alter_id=excluded.alter_id, master_id=excluded.master_id, name=excluded.name, voucher_date=excluded.voucher_date,
          changed_at = case when tally.record.hash <> excluded.hash or tally.record.deleted_at is not null then excluded.last_seen else tally.record.changed_at end,
          hash=excluded.hash, payload=excluded.payload, last_seen=excluded.last_seen, deleted_at=null`, p);
      fetched += ch.length;
    }
    // anything of this kind (and window) that was not seen this run has been deleted in Tally
    const del = await db.query(`update tally.record set deleted_at=$3 where company=$1 and kind=$2 and deleted_at is null and last_seen < $3 ${from ? "and voucher_date between $4::date and $5::date" : ""}`, from ? [COMPANY, kind, started, pgDate(from), pgDate(to)] : [COMPANY, kind, started]);
    const c = (await db.query("select count(*) filter (where first_seen=$3) n, count(*) filter (where changed_at=$3 and first_seen<>$3) ch from tally.record where company=$1 and kind=$2 and last_seen=$3", [COMPANY, kind, started])).rows[0];
    await db.query("update tally.sync_run set finished_at=now(),fetched=$2,new=$3,changed=$4,deleted=$5 where id=$1", [run, fetched, +c.n, +c.ch, del.rowCount]);
    console.log(`${kind.padEnd(14)} ${from ? `${from}-${to}` : "all".padEnd(17)} fetched ${String(fetched).padStart(5)} new ${String(c.n).padStart(5)} changed ${String(c.ch).padStart(4)} deleted ${del.rowCount}`);
  } catch (e) { if (!CLOUD) await db.query("update tally.sync_run set finished_at=now(), error=$2 where id=$1", [run, String(e.message).slice(0, 500)]); console.log(kind, "FAILED", e.message, e.cause?.code ?? e.cause?.message ?? ""); if (e.message === "fetch failed") { console.log("Tally is not answering (an error box may be open). Stopping."); await db.end(); process.exit(2); } }
}
const want = (k) => !ONLY.length || ONLY.includes(k);
for (const k of MASTERS) if (want(k)) await sync(k, req(k, "*"));
if (want("Voucher")) { // one calendar month at a time: a whole-range export blocks Tally for a long time
  for (let d = new Date(FROM + "T00:00:00Z"); d <= new Date(TO + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1)) {
    const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, last = new Date(Date.UTC(y, mo, 0)).getUTCDate(), f = `${y}${String(mo).padStart(2, "0")}01`, t = `${y}${String(mo).padStart(2, "0")}${last}`;
    await sync("Voucher", req("Voucher", VOUCHER_METHODS, f, t), f, t);
  }
}
if (!CLOUD) await db.end();
