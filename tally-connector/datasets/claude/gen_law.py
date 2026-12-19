# Deshpande Rao & Associates (invented law firm, Pune). Seed fixed. Run: python gen_law.py
from lib import *
c = Co("Deshpande Rao & Associates", "Law firm", "Maharashtra", dict(gst=True, tds=True, inventory=False, bill_by_bill=True, cost_centres=True, multi_currency=False), 4101)
R = c.rng
c.o["gst_setup"] = dict(registration_type="Regular", gstin="27AAAFD0000A1Z5", e_invoice=False, reverse_charge_cases=True)
c.o["tds_setup"] = dict(tan="PNED00000A", sections=[dict(section="194J", nature="Professional fees", rate_individual=10.0, rate_company=10.0, threshold=30000)])
for g, p, n in [("Client Funds", "Current Liabilities", "Liability"), ("Partners' Capital", "Capital Account", "Liability"), ("Practice Income", "Direct Incomes", "Income"), ("Disbursements", "Current Assets", "Asset")]: c.group(g, p, n)
for n in ["Litigation", "Corporate Advisory", "Intellectual Property", "Arbitration"]: c.o["cost_centres"].append(dict(name=n, category="Practice Area"))
c.o["voucher_types"] += [dict(name="Fee Invoice", parent="Sales"), dict(name="Client Receipt", parent="Receipt"), dict(name="Trust Transfer", parent="Journal")]
c.o["udf_definitions"] += [dict(object="Voucher", field="Matter No", type="text"), dict(object="Ledger", field="Client Code", type="text"), dict(object="Voucher", field="Billing Partner", type="text")]
partners = ["Aniruddha Deshpande", "Meenal Rao", "Kedar Joglekar"]
for i, p in enumerate(partners):
    c.ledger(f"Capital - {p}", "Partners' Capital", [900000, 700000, 500000][i] , "Cr"); c.ledger(f"Drawings - {p}", "Partners' Capital")
c.ledger("HDFC Office A/c 0187", "Bank Accounts", 850000); c.ledger("ICICI Client Money A/c 4410", "Bank Accounts", 0); c.ledger("Petty Cash", "Cash-in-Hand", 15000)
c.ledger("Fixed Deposit - Kotak", "Investments", 1000000); c.ledger("Computers & Software", "Fixed Assets", 305000); c.ledger("Furniture & Fixtures", "Fixed Assets", 0)
c.ledger("Capital - Opening Reserve", "Reserves & Surplus", 0, "Cr")
for n, g in [("TDS Receivable", "Current Assets"), ("Disbursements Recoverable", "Disbursements"), ("Unbilled Fees (WIP)", "Current Assets"), ("Input CGST", "Duties & Taxes"), ("Input SGST", "Duties & Taxes"), ("Input IGST", "Duties & Taxes"),
             ("Output CGST 9%", "Duties & Taxes"), ("Output SGST 9%", "Duties & Taxes"), ("Output IGST 18%", "Duties & Taxes"), ("TDS Payable - Professionals", "Duties & Taxes"), ("Professional Tax Payable", "Duties & Taxes")]: c.ledger(n, g)
for n in ["Litigation Fees", "Corporate Advisory Fees", "IP Fees", "Arbitration Fees"]: c.ledger(n, "Practice Income")
c.ledger("Interest on FD", "Indirect Incomes"); c.ledger("Interest on Delayed Payment", "Indirect Incomes")
for n in ["Salaries", "Office Rent", "Library & Subscriptions", "Travelling & Conveyance", "Electricity", "Telephone & Internet", "Office Expenses", "Bank Charges", "Depreciation", "Counsel Fees Paid", "Bad Debts Written Off", "Professional Indemnity Insurance", "Court Filing Fees (Non-recoverable)"]: c.ledger(n, "Indirect Expenses")
# fix capital to balance openings: Dr 850000+15000+1000000+305000 = 2170000 ; Cr partners 2100000 + reserve
c.o["ledgers"][-1]  # placeholder
for l in c.o["ledgers"]:
    if l["name"] == "Capital - Opening Reserve": l["opening"] = 70000.0
for l in c.o["ledgers"]:
    pass
clients = []
for i in range(48):
    corp = R.random() < 0.55; name = (f"{R.choice(LAST)} {R.choice(['Engineering','Foods','Logistics','Pharma','Textiles','Realty','Infotech','Polymers','Agro','Motors'])} {R.choice(['Pvt Ltd','Ltd','LLP'])}" if corp else c.person())
    if name in [x["name"] for x in clients]: continue
    st = R.choices(["MH", "KA", "DL", "GJ"], [0.62, 0.14, 0.14, 0.10])[0]; trust = R.random() < 0.5
    code = f"CL{i+1:03d}"
    c.ledger(name, "Sundry Debtors", 0, bill_by_bill=True, credit_days=R.choice([15, 30, 45, 60]), state=STATES[st], gstin=(f"{ {'MH':'27','KA':'29','DL':'07','GJ':'24'}[st]}AAC{R.choice('ABCDEFGH')}{i:04d}K1Z{R.randint(1,9)}" if corp else ""), udf={"Client Code": code})
    if trust: c.ledger(f"Client Money - {name}", "Client Funds", 0, "Cr", udf={"Client Code": code})
    clients.append(dict(name=name, st=st, corp=corp, trust=trust, bills=[], code=code))
OPS, CLI = "HDFC Office A/c 0187", "ICICI Client Money A/c 4410"
fees = {"Litigation": "Litigation Fees", "Corporate Advisory": "Corporate Advisory Fees", "Intellectual Property": "IP Fees", "Arbitration": "Arbitration Fees"}
bn = 0; mat = {}
for y, m in months():
    last = dim(y, m)
    day = lambda lo=1, hi=None: dt.date(y, m, R.randint(lo, hi or last))
    # client deposits into the client-money account (retainers / advances against costs)
    for cl in [x for x in clients if x["trust"] and R.random() < 0.22]:
        a = R.choice([25000, 50000, 75000, 100000, 150000, 250000]); dtt = day()
        c.v(dtt, "Client Receipt", [(CLI, a), (f"Client Money - {cl['name']}", -a)], cl["name"], f"Deposit towards costs {cl['code']}")
    # disbursements: from the client account for trusted clients, else office pays and recovers later
    for cl in R.sample(clients, 9):
        a = r2(R.choice([2500, 5000, 12000, 18500, 33000, 60000])); dtt = day(); head = R.choice(["Court fee stamp", "Stamp duty", "Process server", "Certified copies", "Registration charges", "Expert witness"])
        if cl["trust"] and R.random() < 0.6: c.v(dtt, "Payment", [(f"Client Money - {cl['name']}", a), (CLI, -a)], cl["name"], f"{head} paid from client funds")
        else: c.v(dtt, "Payment", [("Disbursements Recoverable", a), (OPS, -a)], cl["name"], f"{head} paid, to be recovered")
    # invoices
    for cl in R.sample(clients, R.randint(18, 30)):
        practice = R.choice(list(fees)); fee = r2(R.choice([40000, 85000, 120000, 175000, 240000, 360000, 500000]) * R.uniform(0.8, 1.3)); disb = R.choice([0, 0, 0, r2(R.choice([4000, 9000, 21000]))])
        dtt = day(); gst = r2(fee * 0.18); bn += 1; bill = f"INV-{fy(dtt)}-{bn:04d}"; matter = mat.setdefault((cl["code"], practice), f"{cl['code']}/{practice[:3].upper()}/{R.randint(1,9)}")
        ent = [(cl["name"], fee + gst + disb, dict(bill=dict(name=bill, type="New Ref", due_days=30))), (fees[practice], -fee, dict(cost_centres=[dict(name=practice, amount=-fee)]))]
        if cl["st"] == "MH": ent += [("Output CGST 9%", -r2(gst / 2)), ("Output SGST 9%", -(gst - r2(gst / 2)))]
        else: ent += [("Output IGST 18%", -gst)]
        if disb: ent.append(("Disbursements Recoverable", -disb))
        c.v(dtt, "Fee Invoice", ent, cl["name"], f"Professional fees {practice} - matter {matter}" + (" and recoverable disbursements" if disb else ""), udf={"Matter No": matter, "Billing Partner": R.choice(partners)})
        cl["bills"].append([bill, fee + gst + disb, fee, dtt])
    # receipts against earlier bills: clients deduct TDS; some pay part; some apply trust money
    for cl in clients:
        for b in list(cl["bills"]):
            if b[3] >= dt.date(y, m, 1) or R.random() > 0.35: continue
            dtt = dt.date(y, m, R.randint(max(1, 1), last)); part = R.random() < 0.18; amt = r2(b[1] * (0.5 if part else 1.0)); tds = r2(b[2] * (0.5 if part else 1.0) * 0.10) if cl["corp"] else 0
            if cl["trust"] and R.random() < 0.3 and not part:  # apply funds held in trust to the invoice
                c.v(dtt, "Trust Transfer", [(f"Client Money - {cl['name']}", b[1]), (cl["name"], -b[1], dict(bill=dict(name=b[0], type="Agst Ref")))], cl["name"], f"Trust funds applied to {b[0]}")
                c.v(dtt, "Contra", [(OPS, b[1]), (CLI, -b[1])], "", f"Transfer from client account against {b[0]}")
                cl["bills"].remove(b); continue
            c.v(dtt, "Receipt", [(OPS, amt - tds), ("TDS Receivable", tds), (cl["name"], -amt, dict(bill=dict(name=b[0], type="Agst Ref")))], cl["name"], f"Received against {b[0]}" + (" less TDS" if tds else ""))
            if part: b[1] = r2(b[1] - amt); b[2] = r2(b[2] * 0.5)
            else: cl["bills"].remove(b)
    # monthly overheads
    sal = r2(R.uniform(380000, 430000)); c.v(dt.date(y, m, last if last != 30 else 31 if False else last), "Payment", [("Salaries", sal), (OPS, -sal)], "", f"Salaries {y}-{m:02d}")
    for n, lo, hi in [("Office Rent", 95000, 95000), ("Electricity", 6000, 14000), ("Telephone & Internet", 4500, 6500), ("Library & Subscriptions", 3000, 21000), ("Travelling & Conveyance", 8000, 45000), ("Office Expenses", 5000, 22000), ("Counsel Fees Paid", 20000, 120000)]:
        a = r2(R.uniform(lo, hi)); c.v(day(3), "Payment", [(n, a), (OPS, -a)], "", f"{n} {y}-{m:02d}")
    c.v(day(10, 18), "Payment", [("Bank Charges", 590), (OPS, -590)], "", "Bank charges")
    if m in (6, 9, 12, 3): a = r2(R.uniform(11000, 14500)); c.v(dt.date(y, m, last), "Receipt", [(OPS, a), ("Interest on FD", -a)], "", "FD interest credited")
    for p in partners: a = R.choice([100000, 125000, 150000]); c.v(day(5, 9), "Payment", [(f"Drawings - {p}", a), (OPS, -a)], "", f"Drawings {p}")
    if m == 3 and y in (2026, 2027): c.v(dt.date(y, 3, last), "Journal", [("Depreciation", 91500), ("Computers & Software", -91500)], "", "Depreciation for the year")
    if m in (3, 6, 9, 12): c.v(dt.date(y, m, last), "Journal", [("Unbilled Fees (WIP)", 0.0)] and [("Unbilled Fees (WIP)", 85000), ("Litigation Fees", -85000)], "", "Unbilled work recognised", optional=True)
# a few bad debts, a cancelled voucher, a renamed ledger and a back-dated entry (recorded under events)
wo = [(cl, b) for cl in clients for b in cl["bills"] if b[3] < d("2026-06-01")][:4]
for cl, b in wo: c.v(d("2026-12-31"), "Journal", [("Bad Debts Written Off", b[1]), (cl["name"], -b[1], dict(bill=dict(name=b[0], type="Agst Ref")))], cl["name"], f"Written off {b[0]} - client untraceable")
c.v(d("2026-02-14"), "Payment", [("Office Expenses", 999), (OPS, -999)], "", "Entered twice by mistake", cancelled=True)
c.o["events"] += [dict(type="rename", target=clients[3]["name"], detail="Client renamed after merger; old name kept in narrations"), dict(type="backdate", target="Fee Invoice", detail="Three invoices raised in April 2026 dated to March 2026"), dict(type="delete", target="Payment", detail="A duplicate rent payment deleted in Nov 2026")]
c.finish("law_firm_1", {"Fee Invoice": "FI", "Client Receipt": "CR", "Trust Transfer": "TT", "Receipt": "RC", "Payment": "PY", "Journal": "JV", "Contra": "CT"},
 "# Deshpande Rao & Associates (law firm, Pune)\nExercises: client-money (trust) ledgers and the 'Client Funds' group, trust funds applied to invoices (journal + contra), disbursements recoverable, TDS deducted by corporate clients, part payments, bill-by-bill with Agst Ref, CGST/SGST vs IGST by client state, practice-area cost centres, custom fields (Matter No, Client Code, Billing Partner), custom voucher types (Fee Invoice, Client Receipt, Trust Transfer), optional WIP journals, a cancelled voucher, bad-debt write-offs and logged rename/backdate/delete events. No stock, no payroll.\n")
