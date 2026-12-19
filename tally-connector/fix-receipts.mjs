// One-off repair for the TEST company: receipts were generated with the bank credited and the customer debited (wrong way round).
// Deletes every current Receipt voucher (numbers read from the staging DB), then re-posts the same receipts with signs flipped.
// Usage: node fix-receipts.mjs "<company>" [--dry]
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
const { Client } = createRequire(import.meta.url)("../rag_backend/node_modules/pg");
const COMPANY = process.argv[2], DRY = process.argv.includes("--dry"); if (!COMPANY) process.exit(1);
const URL = "http://127.0.0.1:9000", x = (s) => String(s).replace(/&/g, "&amp;");
const env = (body) => `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER><BODY><DESC><STATICVARIABLES><SVCURRENTCOMPANY>${x(COMPANY)}</SVCURRENTCOMPANY></STATICVARIABLES></DESC><DATA><TALLYMESSAGE xmlns:UDF="TallyUDF">${body}</TALLYMESSAGE></DATA></BODY></ENVELOPE>`;
const post = async (b) => { const r = await (await fetch(URL, { method: "POST", headers: { "Content-Type": "text/xml" }, body: b })).text(); const g = (t) => +(r.match(new RegExp(`<${t}>(\\d+)</${t}>`))?.[1] ?? 0); return { created: g("CREATED"), deleted: g("DELETED"), exceptions: g("EXCEPTIONS"), err: (r.match(/<LINEERROR>[^<]*/g) ?? []).slice(0, 2).join(" | ") }; };
const flip = (v) => v.replace(/<AMOUNT>(-?[\d.]+)<\/AMOUNT>/g, (_, n) => `<AMOUNT>${n.startsWith("-") ? n.slice(1) : "-" + n}</AMOUNT>`).replace(/<ISDEEMEDPOSITIVE>(Yes|No)<\/ISDEEMEDPOSITIVE>/g, (_, y) => `<ISDEEMEDPOSITIVE>${y === "Yes" ? "No" : "Yes"}</ISDEEMEDPOSITIVE>`);
const files = ["vouchers-01", "vouchers-02", "vouchers-03", "vouchers-04", "vouchers-05", "vouchers-06", "more-7", "full-0", "full-1", "y1-3", "y1-4"].map((f) => `out/${f}.xml`);
const fixed = [];
for (const f of files) for (const v of readFileSync(f, "utf8").match(/<VOUCHER VCHTYPE="Receipt".*?<\/VOUCHER>/gs) ?? []) {
  // Educational mode refuses the 30th; the first load moved those to the 2nd, so do the same here.
  fixed.push(flip(v).replace(/<DATE>(\d{6})30<\/DATE>/, "<DATE>$102</DATE>"));
}
const db = new Client({ connectionString: `postgres://postgres@127.0.0.1:${readFileSync(".pgport", "utf8").trim()}/tally` }); await db.connect();
const cur = (await db.query("select payload->>'VOUCHERNUMBER' num, payload->'DATE'->>'_' d from tally.record where company=$1 and kind='Voucher' and payload->>'VOUCHERTYPENAME'='Receipt' and deleted_at is null", [COMPANY])).rows; await db.end();
console.log(`current receipts in Tally: ${cur.length}; corrected receipts ready: ${fixed.length}`);
if (cur.length !== fixed.length) { console.log("counts differ, stopping before any change"); process.exit(1); }
if (DRY) process.exit(0);
const del = cur.map((r) => `<VOUCHER DATE="${r.d}" TAGNAME="Voucher Number" TAGVALUE="${x(r.num)}" VCHTYPE="Receipt" ACTION="Delete"><DATE>${r.d}</DATE><VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME><VOUCHERNUMBER>${x(r.num)}</VOUCHERNUMBER></VOUCHER>`);
let n = 0; for (let i = 0; i < del.length; i += 100) n += (await post(env(del.slice(i, i + 100).join("")))).deleted;
console.log("deleted", n);
let c = 0; for (let i = 0; i < fixed.length; i += 100) { const r = await post(env(fixed.slice(i, i + 100).join(""))); c += r.created; if (r.exceptions) console.log("exceptions", r.exceptions, r.err); }
console.log("created", c);
