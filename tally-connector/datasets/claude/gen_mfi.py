# Mahalakshmi Micro Finance Pvt Ltd (invented microfinance NBFC, Kolhapur). Seed fixed. Run: python gen_mfi.py
from lib import *
c = Co("Mahalakshmi Micro Finance Pvt Ltd", "Microfinance NBFC", "Maharashtra", dict(gst=True, tds=True, inventory=False, bill_by_bill=False, cost_centres=True, interest=True, multi_currency=False), 4303)
R = c.rng
c.o["gst_setup"] = dict(registration_type="Regular", gstin="27AABCM0000C1Z2", e_invoice=False, reverse_charge_cases=False)
c.o["tds_setup"] = dict(tan="KLPM00000B", sections=[dict(section="194A", nature="Interest paid to non-bank lenders", rate_individual=10.0, rate_company=10.0, threshold=5000)])
c.group("Borrower Loans", "Loans & Advances (Asset)", "Asset"); c.group("Borrowings", "Loans (Liability)", "Liability"); c.group("Provisions for Loan Losses", "Provisions", "Liability")
c.o["voucher_types"] += [dict(name="Loan Disbursement", parent="Payment"), dict(name="Centre Collection", parent="Receipt")]
c.o["udf_definitions"] += [dict(object="Ledger", field="Centre Code", type="text"), dict(object="Ledger", field="Loan Cycle", type="number"), dict(object="Voucher", field="Centre Code", type="text")]
officers = ["Loan Officer - Sunita", "Loan Officer - Dattatray", "Loan Officer - Rani", "Loan Officer - Santosh", "Loan Officer - Vaishali", "Loan Officer - Pramod", "Loan Officer - Shobha", "Loan Officer - Anand"]
c.o["cost_centres"] += [dict(name=o, category="Field Staff") for o in officers]
BANK, CASH = "Kolhapur Urban Co-op Bank A/c", "Cash in Hand - Branch"
c.ledger("Equity Share Capital", "Capital Account", 15000000, "Cr"); c.ledger("Statutory Reserve", "Reserves & Surplus", 600000, "Cr"); c.ledger("Retained Earnings", "Reserves & Surplus", 0, "Cr")
c.ledger(BANK, "Bank Accounts", 3200000); c.ledger("HDFC Collections A/c", "Bank Accounts", 450000); c.ledger(CASH, "Cash-in-Hand", 120000)
c.ledger("SIDBI Term Loan", "Borrowings", 6000000, "Cr"); c.ledger("Bank Cash Credit", "Borrowings", 2500000, "Cr"); c.ledger("NBFC Co-lending Partner Loan", "Borrowings", 0, "Cr")
c.ledger("Office Premises", "Fixed Assets", 2400000); c.ledger("Computers & Handhelds", "Fixed Assets", 380000)
for n in ["Processing Fee Income", "Insurance Commission Income"]: c.ledger(n, "Direct Incomes")
c.ledger("Interest Income on Loans", "Direct Incomes"); c.ledger("Interest on Bank FD", "Indirect Incomes")
for n in ["Output CGST 9%", "Output SGST 9%", "Input CGST 9%", "Input SGST 9%", "TDS Payable 194A", "TDS Receivable", "PF Payable", "Professional Tax Payable"]: c.ledger(n, "Duties & Taxes")
c.ledger("Loan Loss Provision (Balance Sheet)", "Provisions for Loan Losses", 0, "Cr")
for n in ["Interest on Borrowings", "Salaries - Field Staff", "Salaries - Head Office", "Branch Rent", "Travel & Fuel Allowance", "Office Expenses", "Bank Charges", "Loan Loss Provision Expense", "Bad Debts Written Off", "Depreciation", "Audit & Legal Fees", "Training & Meetings"]: c.ledger(n, "Indirect Expenses")
# borrowers: ~720 ledgers, each belongs to a centre and an officer; loans repay weekly over 50 weeks
borrowers = []
for i in range(720):
    nm = f"{R.choice(FIRST)} {R.choice(LAST)} (C{i//9+1:02d})"
    if f"Loan - {nm}" in c.names: nm = f"{nm}-{i}"
    off = officers[(i // 9) % 8]; centre = f"CEN-{i//9+1:03d}"
    c.ledger(f"Loan - {nm}", "Borrower Loans", 0, udf={"Centre Code": centre, "Loan Cycle": 1}); borrowers.append(dict(n=f"Loan - {nm}", off=off, centre=centre, start=R.choice(list(range(0, 90, 3))) + 0, cycle=0))
# opening position: 120 borrowers carry an opening outstanding loan balance; balance reserves with retained earnings
openloans = 0.0
for b in borrowers[:120]:
    amt = r2(R.choice([4000, 8000, 12000, 16000, 20000, 25000])); openloans += amt
    for l in c.o["ledgers"]:
        if l["name"] == b["n"]: l["opening"] = amt
    b["paid"] = amt; b["open"] = amt
dr = 3200000 + 450000 + 120000 + 2400000 + 380000 + openloans; cr = 15000000 + 600000 + 6000000 + 2500000
for l in c.o["ledgers"]:
    if l["name"] == "Retained Earnings": l["opening"], l["opening_side"] = abs(r2(dr - cr)), ("Cr" if dr > cr else "Dr")
start = d("2025-04-01"); week = 7; weeks = list(range(0, 104)); loans = []  # each loan: borrower, principal, first_week, instalments paid
# disbursements: borrowers join in batches; a second cycle after the first completes
def disburse(b, wk, cycle):
    dtt = start + dt.timedelta(days=wk * week); 
    if dtt > d("2027-03-31"): return None
    p = R.choice([10000, 15000, 20000, 25000, 30000, 40000, 50000]); fee = r2(p * 0.01); gst = r2(fee * 0.18); h = r2(gst / 2)
    c.v(dtt, "Loan Disbursement", [(b["n"], p), (BANK, -(p - fee - gst)), ("Processing Fee Income", -fee), ("Output CGST 9%", -h), ("Output SGST 9%", -(gst - h))], b["n"], f"Loan cycle {cycle} disbursed, centre {b['centre']}", udf={"Centre Code": b["centre"]})
    return dict(b=b, p=p, first=wk + 1, paid=0, n=50, int_per=r2(p * 0.22 / 52))
for b in borrowers[120:]:
    ln = disburse(b, b["start"], 1)
    if ln: loans.append(ln)
for b in borrowers[:120]:  # carried loans keep repaying from week 1
    loans.append(dict(b=b, p=b["open"], first=1, paid=0, n=max(8, int(R.uniform(10, 40))), int_per=r2(b["open"] * 0.22 / 52), carried=True))
nextcycle = []
for wk in weeks:
    dtt = start + dt.timedelta(days=wk * week)
    if dtt > d("2027-03-31"): break
    for off in officers:
        act = [l for l in loans if l["b"]["off"] == off and l["first"] <= wk and l["paid"] < l["n"] and not l.get("npa")]
        if not act: continue
        ent = []; tot = 0.0; ints = 0.0
        for l in act:
            if R.random() < 0.035: continue  # missed this week
            pr = r2(l["p"] / l["n"]) if l.get("carried") else r2(l["p"] / 50); ii = l["int_per"]; l["paid"] += 1
            ent.append((l["b"]["n"], -pr)); tot += pr + ii; ints += ii
            if l["paid"] >= l["n"] and not l.get("carried"): nextcycle.append((l["b"], wk + R.randint(1, 4)))
        if not ent: continue
        c.v(dtt, "Centre Collection", [(CASH, r2(tot))] + [(n, a) for n, a in ent] + [("Interest Income on Loans", -r2(ints), dict(cost_centres=[dict(name=off, amount=-r2(ints))]))], "", f"Weekly collection {off}", udf={"Centre Code": act[0]["b"]["centre"]})
    # repeat loans for graduated borrowers
    for b, w in [x for x in nextcycle if x[1] <= wk]:
        nextcycle.remove((b, w)); b["cycle"] += 1
        if b["cycle"] <= 1:
            ln = disburse(b, wk, b["cycle"] + 1)
            if ln: loans.append(ln)
    # deposit cash to bank twice a week
    if wk % 1 == 0:
        bal = 0
    # silent NPA: a few borrowers stop paying
    if wk in (30, 60):
        for l in R.sample([x for x in loans if x["paid"] < x["n"] - 5 and not x.get("npa")], 12): l["npa"] = True
# cash deposits: one per week per branch (sum of that week's collections), computed from the vouchers
byweek = {}
for v in c.pending:
    if v["type"] == "Centre Collection": byweek[v["date"]] = byweek.get(v["date"], 0) + v["ledger_entries"][0]["amount"]
for dte, a in byweek.items(): c.v(d(dte) + dt.timedelta(days=1), "Contra", [(BANK, a), (CASH, -a)], "", "Weekly collections deposited")
# monthly finance and overheads
for y, m in months():
    last = dim(y, m); day = lambda lo=1, hi=None: dt.date(y, m, R.randint(lo, hi or last))
    for n, lo, hi, g in [("Salaries - Field Staff", 330000, 360000, 0), ("Salaries - Head Office", 190000, 210000, 0), ("Branch Rent", 78000, 78000, 0), ("Travel & Fuel Allowance", 60000, 95000, 0), ("Office Expenses", 18000, 41000, 0), ("Training & Meetings", 8000, 30000, 0)]:
        a = r2(R.uniform(lo, hi)); c.v(day(2, 8), "Payment", [(n, a), (BANK, -a)], "", f"{n} {y}-{m:02d}")
    ti = r2(60000 + 12000 * R.random()); tds = r2(ti * 0.10); c.v(dt.date(y, m, last), "Payment", [("Interest on Borrowings", ti), (BANK, -(ti - tds)), ("TDS Payable 194A", -tds)], "SIDBI Term Loan", "Interest on term loan net of TDS")
    c.v(day(10, 14), "Payment", [("Interest on Borrowings", 21000), (BANK, -21000)], "", "Cash credit interest")
    c.v(day(15, 22), "Payment", [("SIDBI Term Loan", 250000), (BANK, -250000)], "", "Term loan instalment")
    c.v(day(20, 25), "Payment", [("Bank Charges", 1180), (BANK, -1180)], "", "Bank charges")
    if m in (3, 6, 9, 12): a = r2(R.uniform(22000, 31000)); c.v(dt.date(y, m, last), "Receipt", [(BANK, a), ("Interest on Bank FD", -a)], "", "FD interest")
    if m % 3 == 0: c.v(dt.date(y, m, last), "Journal", [("Loan Loss Provision Expense", 175000), ("Loan Loss Provision (Balance Sheet)", -175000)], "", "Quarterly provision for loan losses")
    if (y, m) == (2025, 10): c.v(dt.date(y, m, 20), "Receipt", [(BANK, 4000000), ("NBFC Co-lending Partner Loan", -4000000)], "", "Co-lending line drawn")
    if (y, m) == (2026, 9): c.v(dt.date(y, m, 15), "Receipt", [(BANK, 2000000), ("Bank Cash Credit", -2000000)], "", "Cash credit drawn")
    if m == 3: c.v(dt.date(y, 3, last), "Journal", [("Depreciation", 94500), ("Computers & Handhelds", -94500)], "", "Depreciation for the year")
# write off the NPA borrowers' remaining principal at 2027-02
for l in [x for x in loans if x.get("npa")][:10]:
    rem = r2(l["p"] - l["paid"] * (l["p"] / (l["n"] if l.get("carried") else 50)))
    if rem > 100: c.v(d("2027-02-28"), "Journal", [("Bad Debts Written Off", rem), (l["b"]["n"], -rem)], "", "Written off after 180 days overdue", optional=False)
c.o["events"] += [dict(type="edit", target="Centre Collection", detail="A weekly collection of Rs 1,200 posted to the wrong borrower and corrected by journal in Jan 2026"), dict(type="backdate", target="Loan Disbursement", detail="Disbursements of the first Diwali week entered 10 days late"), dict(type="delete", target="Contra", detail="Duplicate deposit entry removed in Sept 2026")]
c.finish("mfi_nbfc_1", {"Loan Disbursement": "LD", "Centre Collection": "CC", "Receipt": "RC", "Payment": "PY", "Journal": "JV", "Contra": "CT"},
 "# Mahalakshmi Micro Finance (microfinance NBFC, Kolhapur)\nExercises: ~720 borrower ledgers (small loans), weekly group collections as one voucher with dozens of ledger lines (principal per borrower plus interest income to a field-officer cost centre), processing fee with GST at disbursement, repeat loan cycles, carried opening loan balances, missed instalments, NPA write-offs, quarterly provision journals, co-lending and bank borrowings, interest with TDS, weekly cash-to-bank contra. No stock, no bill-by-bill.\n")
