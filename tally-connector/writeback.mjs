// Write a journal from our product into TallyPrime, safely.
//   node writeback.mjs preview "<company>" spec.json   -> validates, shows the voucher, changes nothing in Tally
//   node writeback.mjs send    "<company>" spec.json   -> posts it once (the spec's key makes retries harmless)
// A spec is { key, date:"YYYYMMDD", narration, entries:[{ledger, amount}] } (amount: debit +, credit -), or the salary shortcut
// { key, type:"salary", month:"2026-12", gross, deductions:{pf,esi,pt}, departments:{<cost centre>: amount} }.
// Also: { key, type:"payment"|"receipt", date, party, bank, amount, narration } - money out of / into a bank ledger.
// Ledger roles (salary_expense, pf_payable, esi_payable, pt_payable, salary_payable) come from tally.mapping, else the defaults below.
// Safety: balanced entries only, every ledger must already exist, one outbox row per key, and before any (re)send we look in
// Tally for the key so a crash between "posted" and "recorded" can never create a duplicate.
import { readFileSync } from "node:fs";
import { makeTally, money } from "./voucher.mjs";
import { createRequire } from "node:module";
const { Client } = createRequire(import.meta.url)("../rag_backend/node_modules/pg");
const [mode, COMPANY, specFile] = process.argv.slice(2); if (!["preview", "send"].includes(mode) || !COMPANY || !specFile) { console.error('usage: node writeback.mjs preview|send "<company>" spec.json'); process.exit(1); }
const { send: tallySend } = makeTally(COMPANY);

const DEFAULT_ROLES = { salary_expense: "Salaries & Wages", pf_payable: "PF Payable", esi_payable: "ESI Payable", pt_payable: "Professional Tax Payable", salary_payable: "Salary Payable" };
let role = (r) => DEFAULT_ROLES[r];
function expand(spec) { // the shortcuts become plain entries
  if (spec.type === "payment" || spec.type === "receipt") { // a payment debits the party and credits the bank; a receipt the reverse
    const d = spec.type === "payment" ? 1 : -1;
    return { key: spec.key, vtype: spec.type === "payment" ? "Payment" : "Receipt", date: spec.date, narration: spec.narration ?? `${spec.type} ${spec.party}`, entries: [{ ledger: spec.party, amount: d * spec.amount }, { ledger: spec.bank, amount: -d * spec.amount }] };
  }
  if (spec.type !== "salary") return spec;
  const { gross, deductions = {}, departments = {} } = spec, ded = (deductions.pf ?? 0) + (deductions.esi ?? 0) + (deductions.pt ?? 0);
  const [y, m] = spec.month.split("-").map(Number), last = new Date(y, m, 0).getDate();
  const entries = [{ ledger: role("salary_expense"), amount: gross, costCentres: departments },
    ...(deductions.pf ? [{ ledger: role("pf_payable"), amount: -deductions.pf }] : []), ...(deductions.esi ? [{ ledger: role("esi_payable"), amount: -deductions.esi }] : []),
    ...(deductions.pt ? [{ ledger: role("pt_payable"), amount: -deductions.pt }] : []), { ledger: role("salary_payable"), amount: -(gross - ded) }];
  return { key: spec.key, date: `${y}${String(m).padStart(2, "0")}${last}`, narration: `Salary for ${spec.month}`, entries };
}
const db = new Client({ connectionString: `postgres://postgres@127.0.0.1:${readFileSync(".pgport", "utf8").trim()}/tally` }); await db.connect();
const map = Object.fromEntries((await db.query("select role, ledger from tally.mapping where company=$1", [COMPANY])).rows.map((r) => [r.role, r.ledger]));
role = (r) => map[r] ?? DEFAULT_ROLES[r];
const spec = expand(JSON.parse(readFileSync(specFile, "utf8")));
const problems = [];
if (!spec.key || !/^[\w:.-]{3,80}$/.test(spec.key)) problems.push("key must be 3-80 letters, digits or : . _ -");
if (!/^\d{8}$/.test(spec.date ?? "")) problems.push("date must be YYYYMMDD");
const total = spec.entries.reduce((a, l) => a + l.amount, 0); if (Math.abs(total) > 0.005) problems.push(`entries do not balance (off by ${money(total)})`);
if (spec.entries.length < 2) problems.push("a journal needs at least two entries");
const known = new Set((await db.query("select name from tally.record where company=$1 and kind='Ledger' and deleted_at is null", [COMPANY])).rows.map((r) => r.name));
for (const l of spec.entries) if (!known.has(l.ledger)) problems.push(`ledger "${l.ledger}" does not exist in Tally`);
const prior = (await db.query("select status, tally_guid from tally.outbox where key=$1", [spec.key])).rows[0];
console.log(`${spec.key}  ${spec.date}  ${spec.narration}`); for (const l of spec.entries) console.log(`  ${l.amount > 0 ? "Dr" : "Cr"} ${l.ledger.padEnd(28)} ${money(Math.abs(l.amount)).padStart(14)}`);
if (problems.length) { console.log("NOT SAFE TO SEND:\n - " + problems.join("\n - ")); await db.end(); process.exit(1); }
if (prior?.status === "sent") { console.log(`already sent (Tally ${prior.tally_guid}); nothing to do`); await db.end(); process.exit(0); }
if (mode === "preview") { await db.query("insert into tally.outbox(key,company,kind,payload) values($1,$2,'journal',$3) on conflict (key) do nothing", [spec.key, COMPANY, spec]); console.log("preview ok, nothing sent to Tally"); await db.end(); process.exit(0); }

await db.query("insert into tally.outbox(key,company,kind,payload,status) values($1,$2,'journal',$3,'pending') on conflict (key) do update set status='pending', error=null", [spec.key, COMPANY, spec]);
try {
  const { guid, already } = await tallySend(spec);
  if (already) console.log("found in Tally already, recording it without posting again");
  await db.query("update tally.outbox set status='sent', tally_guid=$2, sent_at=now(), error=null where key=$1", [spec.key, guid]);
  console.log("sent. Tally voucher", guid);
} catch (e) { await db.query("update tally.outbox set status='failed', error=$2 where key=$1", [spec.key, String(e.message).slice(0, 500)]); console.log("FAILED:", e.message); process.exitCode = 1; }
await db.end();
