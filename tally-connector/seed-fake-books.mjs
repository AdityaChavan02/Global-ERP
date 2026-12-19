// Fills a TEST company in TallyPrime with varied fake books, through Tally's own XML port (localhost:9000).
// Usage: node seed-fake-books.mjs "<company name>" [--dry]   (--dry only writes the XML files to ./out)
// Never point this at a real company. Educational TallyPrime accepts voucher dates only on the 1st, 2nd and last day of a month.
import { writeFileSync, mkdirSync } from "node:fs";
const COMPANY = process.argv[2]; const DRY = process.argv.includes("--dry");
if (!COMPANY) { console.error("company name needed"); process.exit(1); }
let seed = 20261212; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const pick = (a) => a[Math.floor(rnd() * a.length)]; const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const x = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const cities = [["Pune","Maharashtra","27","411001"],["Mumbai","Maharashtra","27","400001"],["Nashik","Maharashtra","27","422001"],["Ahmedabad","Gujarat","24","380001"],["Chennai","Tamil Nadu","33","600001"],["Bengaluru","Karnataka","29","560001"],["Hyderabad","Telangana","36","500001"],["Delhi","Delhi","07","110001"],["Jaipur","Rajasthan","08","302001"],["Kolkata","West Bengal","19","700001"],["Indore","Madhya Pradesh","23","452001"],["Coimbatore","Tamil Nadu","33","641001"]];
const w1 = ["Shree","Om","Sai","Bharat","Apex","Prime","Vertex","Nova","Kaveri","Sahyadri","Deccan","Ganga","Techno","Precision","Alfa","Metro","Royal","Star","Unity","Zenith"];
const w2 = ["Engineering","Castings","Forgings","Fabricators","Industries","Tools","Metals","Polymers","Machines","Automation","Exports","Traders","Enterprises","Hydraulics","Components"];
const w3 = ["Pvt Ltd","LLP","& Co","Ltd","Industries"];
const names = new Set(); const mkName = () => { for (;;) { const n = `${pick(w1)} ${pick(w2)} ${pick(w3)}`; if (!names.has(n)) { names.add(n); return n; } } };
const gstin = (st) => `${st}${String.fromCharCode(65+int(0,25))}${String.fromCharCode(65+int(0,25))}${String.fromCharCode(65+int(0,25))}${String.fromCharCode(65+int(0,25))}${String.fromCharCode(65+int(0,25))}${int(1000,9999)}${String.fromCharCode(65+int(0,25))}1Z${int(0,9)}`;
const mkParty = (parent) => { const c = pick(cities); const n = mkName(); return { name: n, parent, city: c[0], state: c[1], sc: c[2], pin: c[3], addr: [`${int(1,400)}, ${pick(["MIDC","Industrial Estate","Phase II","Sector 7","Link Road","Station Road"])}`, c[0]], gstin: rnd() < 0.85 ? gstin(c[2]) : "", pan: "", mobile: `9${int(100000000,999999999)}`, email: `accounts@${n.toLowerCase().replace(/[^a-z]+/g,"")}.example`, credit: pick([0,15,30,45,60,90]), limit: pick([0,100000,500000,1000000]) }; };
const customers = Array.from({ length: 70 }, () => mkParty("Sundry Debtors"));
const suppliers = Array.from({ length: 35 }, () => mkParty("Sundry Creditors"));
const banks = ["HDFC Bank A/c 0451","ICICI Bank CC A/c","SBI Current A/c"]; const uoms = ["Nos","Kgs","Mtr","Set","Box"];
const items = Array.from({ length: 60 }, (_, i) => ({ name: `${pick(["Gear","Shaft","Bearing Housing","Flange","Valve Body","Pump Casing","Bracket","Coupling","Spindle","Sprocket"])} ${pick(["A","B","C","X","Z"])}${100+i}`, unit: pick(uoms), rate: int(80, 9000), hsn: pick(["8483","7326","8481","8413","8708"]), group: pick(["Finished Goods","Raw Material","Spares"]) }));
const godowns = ["Main Store","Pune Plant","Mumbai Depot","Scrap Yard"]; const costCentres = ["Pune Unit","Export Division","Service Division","Head Office"];

// ---- masters ----
const nl = (n) => `<LANGUAGENAME.LIST><NAME.LIST TYPE="String"><NAME>${x(n)}</NAME></NAME.LIST><LANGUAGEID>1033</LANGUAGEID></LANGUAGENAME.LIST>`;
const grp = (n, p) => `<GROUP NAME="${x(n)}" ACTION="Create"><NAME>${x(n)}</NAME><PARENT>${x(p)}</PARENT>${nl(n)}</GROUP>`;
const led = (n, p, extra = "") => `<LEDGER NAME="${x(n)}" ACTION="Create"><NAME>${x(n)}</NAME><PARENT>${x(p)}</PARENT>${extra}${nl(n)}</LEDGER>`;
const partyLed = (p) => led(p.name, p.parent, `<ADDRESS.LIST TYPE="String"><ADDRESS>${x(p.addr[0])}</ADDRESS><ADDRESS>${x(p.addr[1])}</ADDRESS></ADDRESS.LIST><LEDSTATENAME>${x(p.state)}</LEDSTATENAME><PINCODE>${p.pin}</PINCODE><COUNTRYNAME>India</COUNTRYNAME>${p.gstin ? `<PARTYGSTIN>${p.gstin}</PARTYGSTIN><GSTREGISTRATIONTYPE>Regular</GSTREGISTRATIONTYPE>` : `<GSTREGISTRATIONTYPE>Unregistered</GSTREGISTRATIONTYPE>`}<LEDGERMOBILE>${p.mobile}</LEDGERMOBILE><EMAIL>${x(p.email)}</EMAIL><ISBILLWISEON>Yes</ISBILLWISEON>${p.credit ? `<BILLCREDITPERIOD>${p.credit} Days</BILLCREDITPERIOD>` : ""}${p.limit ? `<CREDITLIMIT>${p.limit}</CREDITLIMIT>` : ""}`);
const masters = [
  grp("Customers - Export","Sundry Debtors"), grp("Customers - Domestic","Sundry Debtors"), grp("Doubtful Debts (NPA)","Current Assets"), grp("Employee Advances","Current Assets"),
  ...["Sales - Domestic","Sales - Export","Sales - Service"].map((n) => led(n,"Sales Accounts")), ...["Purchase - Raw Material","Purchase - Spares"].map((n) => led(n,"Purchase Accounts")),
  ...["Output CGST","Output SGST","Output IGST","Input CGST","Input SGST","Input IGST","TDS Payable","TDS Receivable"].map((n) => led(n,"Duties & Taxes")),
  ...["Salaries & Wages","Rent","Electricity","Freight Outward","Bank Charges","Repairs & Maintenance","Bad Debts Written Off","Provision for Doubtful Debts (P&L)","Interest Paid","Professional Fees"].map((n) => led(n,"Indirect Expenses")),
  led("Interest Received","Indirect Incomes"), led("Discount Received","Indirect Incomes"), led("Cash","Cash-in-Hand"),
  ...banks.map((n) => led(n, n.includes("CC") ? "Bank OD A/c" : "Bank Accounts")), led("Provision for Doubtful Debts","Doubtful Debts (NPA)"), led("Customer Advances Received","Current Liabilities"),
  led("Employee Advance - Test","Employee Advances"), led("Machinery","Fixed Assets"), led("Term Loan - SBI","Secured Loans"), led("Share Capital","Capital Account"),
  ...customers.map((c, i) => partyLed({ ...c, parent: i % 4 === 0 ? "Customers - Export" : "Customers - Domestic" })), ...suppliers.map(partyLed),
  ...godowns.map((g) => `<GODOWN NAME="${x(g)}" ACTION="Create"><NAME>${x(g)}</NAME><PARENT/></GODOWN>`),
  ...uoms.map((u) => `<UNIT NAME="${u}" ACTION="Create"><NAME>${u}</NAME><ISSIMPLEUNIT>Yes</ISSIMPLEUNIT></UNIT>`),
  ...["Finished Goods","Raw Material","Spares"].map((g) => `<STOCKGROUP NAME="${g}" ACTION="Create"><NAME>${g}</NAME><PARENT/></STOCKGROUP>`),
  ...items.map((s) => `<STOCKITEM NAME="${x(s.name)}" ACTION="Create"><NAME>${x(s.name)}</NAME><PARENT>${s.group}</PARENT><BASEUNITS>${s.unit}</BASEUNITS><HSNCODE>${s.hsn}</HSNCODE><OPENINGBALANCE>${int(20,400)} ${s.unit}</OPENINGBALANCE><OPENINGVALUE>${int(20,400)*s.rate}</OPENINGVALUE><OPENINGRATE>${s.rate}/${s.unit}</OPENINGRATE></STOCKITEM>`),
  ...costCentres.map((c) => `<COSTCENTRE NAME="${x(c)}" ACTION="Create"><NAME>${x(c)}</NAME><CATEGORY>Primary Cost Category</CATEGORY></COSTCENTRE>`),
].join("");
const env = (report, body) => `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>${report}</ID></HEADER><BODY><DESC><STATICVARIABLES><SVCURRENTCOMPANY>${x(COMPANY)}</SVCURRENTCOMPANY></STATICVARIABLES></DESC><DATA><TALLYMESSAGE xmlns:UDF="TallyUDF">${body}</TALLYMESSAGE></DATA></BODY></ENVELOPE>`;

// ---- vouchers ----
const days = []; for (let m = 0; m < 9; m++) { const y = 2026, mo = 4 + m, last = new Date(y, mo, 0).getDate(); for (const d of (last === 31 ? [1, 2, 31] : [1, 2])) days.push(`${y}${String(mo).padStart(2,"0")}${String(d).padStart(2,"0")}`); }
const lines = (entries) => entries.map(([n, amt, bill]) => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${x(n)}</LEDGERNAME><ISDEEMEDPOSITIVE>${amt < 0 ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${(+amt).toFixed(2)}</AMOUNT>${bill ? `<BILLALLOCATIONS.LIST><NAME>${x(bill[0])}</NAME><BILLTYPE>${bill[1]}</BILLTYPE><AMOUNT>${(+amt).toFixed(2)}</AMOUNT></BILLALLOCATIONS.LIST>` : ""}</ALLLEDGERENTRIES.LIST>`).join("");
let vno = 0; const vch = (type, date, party, entries, narr) => `<VOUCHER VCHTYPE="${type}" ACTION="Create"><DATE>${date}</DATE><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME><VOUCHERNUMBER>${type.slice(0,2).toUpperCase()}/${String(++vno).padStart(5,"0")}</VOUCHERNUMBER>${party ? `<PARTYLEDGERNAME>${x(party)}</PARTYLEDGERNAME>` : ""}<NARRATION>${x(narr)}</NARRATION>${lines(entries)}</VOUCHER>`;
const open = []; const vouchers = [];
for (const date of days) {
  for (let k = int(8, 14); k > 0; k--) { // sales invoices
    const c = pick(customers), base = int(5, 400) * 1000, exp = c.parent === "Customers - Export" || customers.indexOf(c) % 4 === 0, inter = exp || c.sc !== "27", gst = inter ? 0.18 : 0.09, ref = `INV-${date.slice(2,6)}-${++vno}`;
    const tax = Math.round(base * gst * 100) / 100, total = base + tax * (inter ? 1 : 2);
    vouchers.push(vch("Sales", date, c.name, [[c.name, -total, [ref, "New Ref"]], [exp ? "Sales - Export" : pick(["Sales - Domestic","Sales - Service"]), base], ...(inter ? [["Output IGST", tax]] : [["Output CGST", tax], ["Output SGST", tax]])], `Invoice ${ref}`));
    open.push({ c, ref, total, date });
  }
  for (let k = int(3, 6); k > 0; k--) { const s = pick(suppliers), base = int(3, 150) * 1000, ref = `PB-${++vno}`, t = Math.round(base * 0.09 * 100) / 100;
    vouchers.push(vch("Purchase", date, s.name, [[s.name, base + 2 * t, [ref, "New Ref"]], [pick(["Purchase - Raw Material","Purchase - Spares"]), -base], ["Input CGST", -t], ["Input SGST", -t]], `Bill ${ref}`)); }
  for (let k = int(4, 9); k > 0 && open.length; k--) { // collections: most paid in full, some part, old ones left open (becomes overdue / doubtful)
    const i = Math.floor(rnd() * open.length), o = open[i]; if (date <= o.date) continue; const part = rnd() < 0.2, amt = part ? Math.round(o.total * pick([0.3, 0.5, 0.7])) : o.total, bank = pick(banks.slice(0, 2));
    vouchers.push(vch("Receipt", date, o.c.name, [[bank, amt], [o.c.name, -amt, [o.ref, "Agst Ref"]]], `Received against ${o.ref}`)); if (part) o.total -= amt; else open.splice(i, 1); }
  for (let k = int(2, 5); k > 0; k--) { const e = pick(["Rent","Electricity","Freight Outward","Bank Charges","Repairs & Maintenance","Professional Fees","Interest Paid"]); vouchers.push(vch("Payment", date, "", [[e, -int(2, 60) * 1000], [pick(banks.slice(0, 2)), int(2, 60) * 1000]].map(([n, a], j, arr) => [n, j ? Math.abs(arr[0][1]) : arr[0][1]]), `${e} paid`)); }
  vouchers.push(vch("Payment", date, "", [["Salaries & Wages", -int(250, 420) * 1000], [banks[0], int(250, 420) * 1000]].map(([n, a], j, arr) => [n, j ? Math.abs(arr[0][1]) : arr[0][1]]), "Monthly salary"));
  if (date.endsWith("30") || date.endsWith("31")) vouchers.push(vch("Journal", date, "", [["Interest Paid", -int(5, 40) * 1000], ["Term Loan - SBI", int(5, 40) * 1000]].map(([n, a], j, arr) => [n, j ? Math.abs(arr[0][1]) : arr[0][1]]), "Interest accrual"));
}
// NPA: invoices still open after 120+ days are written off in part and provided for
for (const o of open.filter((o) => o.date <= "20260630").slice(0, 12)) { const w = Math.round(o.total * 0.5);
  vouchers.push(vch("Journal", "20261130", "", [["Bad Debts Written Off", -w], [o.c.name, w, [o.ref, "Agst Ref"]]], `Part write-off ${o.ref}`));
  vouchers.push(vch("Journal", "20261130", "", [["Provision for Doubtful Debts (P&L)", -(o.total - w)], ["Provision for Doubtful Debts", o.total - w]], `Provision ${o.ref}`)); }

mkdirSync("out", { recursive: true });
const batches = [["masters", env("All Masters", masters)]]; for (let i = 0; i < vouchers.length; i += 120) batches.push([`vouchers-${String(i / 120 + 1).padStart(2,"0")}`, env("Vouchers", vouchers.slice(i, i + 120).join(""))]);
for (const [n, b] of batches) writeFileSync(`out/${n}.xml`, b);
console.log(`prepared ${customers.length} customers, ${suppliers.length} suppliers, ${items.length} stock items, ${vouchers.length} vouchers in ${batches.length} files (./out)`);
if (!DRY) for (const [n, b] of batches) {
  const r = await (await fetch("http://127.0.0.1:9000", { method: "POST", headers: { "Content-Type": "text/xml" }, body: b })).text();
  const g = (t) => +(r.match(new RegExp(`<${t}>(\\d+)</${t}>`))?.[1] ?? 0);
  console.log(n, `created ${g("CREATED")} altered ${g("ALTERED")} errors ${g("ERRORS")} exceptions ${g("EXCEPTIONS")}`, (r.match(/<LINEERROR>[^<]*/g) ?? []).slice(0, 3).join(" | "));
}
