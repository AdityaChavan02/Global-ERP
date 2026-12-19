// Reconcile the staging mirror against Tally's own ledger closing balances.
// For each ledger: Tally (closing - opening) must equal the sum of that ledger's entries in staged, live, non-optional,
// non-cancelled vouchers that post to the books (memorandum and reversing journals do not). Usage: node reconcile.mjs "<company>" [--from=2025-04-01] [--to=2027-03-31]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { Client } = createRequire(import.meta.url)("../rag_backend/node_modules/pg");
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? "").slice(k.length + 3) || d;
const COMPANY = process.argv[2], FROM = arg("from", "2025-04-01"), TO = arg("to", "2027-03-31"); if (!COMPANY) process.exit(1);
const d8 = (s) => s.replaceAll("-", "");
const xml = await (await fetch("http://127.0.0.1:9000", { method: "POST", headers: { "Content-Type": "text/xml" }, body: `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>LB</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${COMPANY}</SVCURRENTCOMPANY><SVFROMDATE TYPE="Date">${d8(FROM)}</SVFROMDATE><SVTODATE TYPE="Date">${d8(TO)}</SVTODATE></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="LB" ISMODIFY="No"><TYPE>Ledger</TYPE><NATIVEMETHOD>Name, Parent, OpeningBalance, ClosingBalance</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>` })).text();
const num = (b, k) => { const m = b.match(new RegExp(`<${k}[^>]*>([^<]*)<`)); return m && m[1].trim() ? parseFloat(m[1]) : 0; };
const un = (s) => s.replace(/&amp;/g, "&").replace(/&#4;/g, "").trim();
const tally = new Map(); for (const m of xml.matchAll(/<LEDGER NAME="([^"]*)".*?<\/LEDGER>/gs)) tally.set(un(m[1]), { open: num(m[0], "OPENINGBALANCE"), close: num(m[0], "CLOSINGBALANCE") });
const db = new Client({ connectionString: `postgres://postgres@127.0.0.1:${readFileSync(".pgport", "utf8").trim()}/tally` }); await db.connect();
const { rows } = await db.query(`
  select e->>'LEDGERNAME' ledger, sum((e->>'AMOUNT')::numeric) amt
  from tally.record r,
       lateral jsonb_array_elements(case jsonb_typeof(r.payload->'ALLLEDGERENTRIES.LIST') when 'array' then r.payload->'ALLLEDGERENTRIES.LIST' when 'object' then jsonb_build_array(r.payload->'ALLLEDGERENTRIES.LIST') else '[]'::jsonb end) e
  where r.company=$1 and r.kind='Voucher' and r.deleted_at is null
    and coalesce(r.payload->'ISOPTIONAL'->>'_', r.payload->>'ISOPTIONAL', 'No')<>'Yes'
    and coalesce(r.payload->'ISCANCELLED'->>'_', r.payload->>'ISCANCELLED', 'No')<>'Yes'
    and r.payload->>'VOUCHERTYPENAME' not in ('Memorandum','Reversing Journal') -- these never post to the books
    and r.voucher_date between $2 and $3
  group by 1`, [COMPANY, FROM, TO]); await db.end();
const staged = new Map(rows.map((r) => [r.ledger, +r.amt]));
let bad = 0, ok = 0, tOpen = 0; const worst = [];
for (const [name, t] of tally) { const exp = t.close - t.open, got = staged.get(name) ?? 0; tOpen += t.open; if (Math.abs(exp - got) < 0.5) ok++; else { bad++; worst.push([name, exp, got, exp - got]); } }
for (const n of staged.keys()) if (!tally.has(n)) { bad++; worst.push([`${n} (not in Tally's ledger list)`, 0, staged.get(n), -staged.get(n)]); }
console.log(`ledgers compared ${tally.size}: matching ${ok}, differing ${bad}; vouchers' entries sum to ${[...staged.values()].reduce((a, b) => a + b, 0).toFixed(2)} (should be 0)`);
console.log(`sum of opening balances ${tOpen.toFixed(2)} (a non-zero value is an opening difference in the test data, not a sync fault)`);
for (const [n, e, g, d] of worst.sort((a, b) => Math.abs(b[3]) - Math.abs(a[3])).slice(0, 12)) console.log(`  ${n.padEnd(36)} tally ${e.toFixed(2).padStart(15)}  staged ${g.toFixed(2).padStart(15)}  diff ${d.toFixed(2).padStart(13)}`);
