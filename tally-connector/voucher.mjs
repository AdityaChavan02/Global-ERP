// Posting a voucher to TallyPrime and finding it again. Shared by writeback.mjs (command line) and agent.mjs (approved sends).
const x = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const money = (n) => (Math.round(n * 100) / 100).toFixed(2);
export function makeTally(COMPANY, URL = process.env.TALLY_URL ?? "http://127.0.0.1:9000") {
function voucherXml(s) {
  const e = s.entries.map((l) => {
    const cc = l.costCentres && Object.keys(l.costCentres).length ? `<CATEGORYALLOCATIONS.LIST><CATEGORY>Primary Cost Category</CATEGORY>${Object.entries(l.costCentres).map(([n, a]) => `<COSTCENTREALLOCATIONS.LIST><NAME>${x(n)}</NAME><AMOUNT>${money(-a)}</AMOUNT></COSTCENTREALLOCATIONS.LIST>`).join("")}</CATEGORYALLOCATIONS.LIST>` : "";
    return `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${x(l.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${l.amount > 0 ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${money(-l.amount)}</AMOUNT>${cc}</ALLLEDGERENTRIES.LIST>`; // Tally: debit is negative
  }).join("");
  return `<VOUCHER VCHTYPE="${s.vtype ?? "Journal"}" ACTION="Create"><DATE>${s.date}</DATE><VOUCHERTYPENAME>${s.vtype ?? "Journal"}</VOUCHERTYPENAME><REFERENCE>${x(s.key)}</REFERENCE><NARRATION>${x(s.narration)} [ref:${x(s.key)}]</NARRATION>${e}</VOUCHER>`;
}
const envelope = (body) => `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER><BODY><DESC><STATICVARIABLES><SVCURRENTCOMPANY>${x(COMPANY)}</SVCURRENTCOMPANY></STATICVARIABLES></DESC><DATA><TALLYMESSAGE xmlns:UDF="TallyUDF">${body}</TALLYMESSAGE></DATA></BODY></ENVELOPE>`;
async function findInTally(key, date) { // is there already a voucher carrying our key? (look at that whole month)
  const from = date.slice(0, 6) + "01", to = date.slice(0, 6) + "31";
  const xml = await (await fetch(URL, { method: "POST", headers: { "Content-Type": "text/xml" }, body: `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>WB</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${x(COMPANY)}</SVCURRENTCOMPANY><SVFROMDATE TYPE="Date">${from}</SVFROMDATE><SVTODATE TYPE="Date">${to}</SVTODATE></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="WB" ISMODIFY="No"><TYPE>Voucher</TYPE><NATIVEMETHOD>GUID, Date, VoucherTypeName, Reference, Narration</NATIVEMETHOD></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>` })).text();
  for (const v of xml.matchAll(/<VOUCHER [^>]*>.*?<\/VOUCHER>/gs)) if (v[0].includes(`[ref:${x(key)}]`) || new RegExp(`<REFERENCE[^>]*>${x(key).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}<`).test(v[0])) return (v[0].match(/<GUID[^>]*>([^<]*)</) ?? [])[1] ?? "found";
  return null;
}

  // Post once, safely: look for the key first (a crash after posting must not post twice), post, read the GUID back.
  async function send(spec) {
    let guid = await findInTally(spec.key, spec.date);
    if (guid) return { guid, already: true };
    const r = await (await fetch(URL, { method: "POST", headers: { "Content-Type": "text/xml" }, body: envelope(voucherXml(spec)) })).text();
    if (!/<CREATED>1</.test(r.replace(/\s/g, ""))) throw new Error((r.match(/<LINEERROR>[^<]*/g) ?? ["Tally did not create the voucher"]).join(" | ").replace(/<\/?LINEERROR>/g, ""));
    guid = await findInTally(spec.key, spec.date); if (!guid) throw new Error("posted but could not read it back");
    return { guid, already: false };
  }
  return { send, findInTally, voucherXml };
}
