# Shree Sai Distributors (invented FMCG distributor, Nashik). Seed fixed. Run: python gen_fmcg.py
from lib import *
c = Co("Shree Sai Distributors", "FMCG distributor", "Maharashtra", dict(gst=True, tds=False, inventory=True, godowns=True, batches=False, cost_centres=True, bill_by_bill=True, price_levels=True), 4202)
R = c.rng
c.o["gst_setup"] = dict(registration_type="Regular", gstin="27AAEFS0000B1Z8", e_invoice=False, reverse_charge_cases=False)
c.group("Principals", "Sundry Creditors", "Liability"); c.group("Retailers", "Sundry Debtors", "Asset"); c.group("Schemes & Claims", "Current Assets", "Asset")
c.o["units"] = [dict(name="Pcs", decimals=0), dict(name="Cases", decimals=0)]
c.o["godowns"] = [dict(name="Main Godown"), dict(name="Damaged Godown")]
for n in ["Salesman - Ravi", "Salesman - Imran", "Salesman - Gopal", "Salesman - Sachin", "Salesman - Tushar", "Counter Sales"]: c.o["cost_centres"].append(dict(name=n, category="Sales Team"))
c.o["udf_definitions"] += [dict(object="StockItem", field="Principal SKU Code", type="text"), dict(object="Voucher", field="Route", type="text")]
c.o["price_levels"] = [dict(name="Wholesale", item_prices=[]), dict(name="Retail Star Outlet", item_prices=[])]
c.o["voucher_types"] += [dict(name="Tax Invoice", parent="Sales"), dict(name="Scheme Credit Note", parent="Credit Note")]
for n, nat in [("Owner's Capital", "Cr")]: pass
c.ledger("Owner's Capital", "Capital Account", 2650000, "Cr"); c.ledger("Drawings", "Capital Account")
BK, CASH = "Bank of Maharashtra CC A/c", "Cash in Hand"
c.ledger(BK, "Bank Accounts", 420000); c.ledger("UPI Collections - HDFC", "Bank Accounts", 0); c.ledger(CASH, "Cash-in-Hand", 85000)
c.ledger("Bank Cash Credit Loan", "Secured Loans", 1200000, "Cr"); c.ledger("Delivery Vehicles", "Fixed Assets", 1150000); c.ledger("Godown Racking", "Fixed Assets", 180000)
for n in ["Input CGST 2.5%", "Input SGST 2.5%", "Input CGST 9%", "Input SGST 9%", "Input IGST 5%", "Input IGST 18%", "Output CGST 2.5%", "Output SGST 2.5%", "Output CGST 9%", "Output SGST 9%", "Output IGST 5%", "Output IGST 18%"]: c.ledger(n, "Duties & Taxes")
c.ledger("Round Off", "Indirect Expenses"); c.ledger("Sales - 5% GST", "Sales Accounts"); c.ledger("Sales - 18% GST", "Sales Accounts"); c.ledger("Cash Sales - Walk-in", "Sales Accounts")
c.ledger("Sales Returns", "Sales Accounts"); c.ledger("Purchase - 5% GST", "Purchase Accounts"); c.ledger("Purchase - 18% GST", "Purchase Accounts")
c.ledger("Scheme Discount Allowed", "Indirect Expenses"); c.ledger("Principal Scheme Claims Receivable", "Schemes & Claims"); c.ledger("Damaged Stock Written Off", "Indirect Expenses")
for n in ["Godown Rent", "Salaries", "Delivery Fuel & Maintenance", "Electricity", "Telephone", "Office Expenses", "Bank Charges", "Interest on Cash Credit", "Commission to Salesmen", "Loading & Unloading"]: c.ledger(n, "Indirect Expenses")
c.ledger("Opening Stock Adjustment", "Reserves & Surplus", 0, "Cr")
principals = []
for pn, st in [("Gujarat Biscuits Co Pvt Ltd", "GJ"), ("Sunrise Foods India Ltd", "KA"), ("PureLeaf Beverages Ltd", "MH"), ("Kitchen King Spices (Unit 2)", "GJ")]:
    c.ledger(pn, "Principals", 0, "Cr", bill_by_bill=True, credit_days=21, state=STATES[st], gstin=f"{ {'GJ':'24','KA':'29','MH':'27'}[st] }AAC{pn[0]}A{R.randint(1000,9999)}K1Z{R.randint(1,9)}"); principals.append(dict(name=pn, st=st, bills=[]))
# stock: 78 SKUs
cats = [("Biscuits", 5, 18, 0), ("Beverages", 18, 28, 1), ("Spices", 5, 40, 2), ("Snacks", 12 and 5, 20, 3)]
items = []; k = 0
for cat, rate, price, pi in cats:
    c.o["stock_groups"].append(dict(name=cat, parent=""))
    for i in range(20 if cat != "Snacks" else 18):
        k += 1; name = f"{R.choice(['Crunchy','Choco','Masala','Classic','Family','Mini','Jumbo','Lemon','Mango','Jeera','Salted','Spicy'])} {cat[:-1] if cat.endswith('s') else cat} {R.choice(['50g','100g','250g','500g','1L','200ml','1kg'])} #{k}"
        gst = 18 if cat == "Beverages" else 5; cost = r2(R.uniform(4, 40) * (1 + (cat == 'Spices'))); per = R.choice([12, 24, 48])
        it = dict(name=name, group=cat, unit="Pcs", hsn=R.choice(["1905", "2202", "0910", "2106"]), gst_rate=gst, opening_qty=R.choice([0, 0, 240, 480, 960]), opening_rate=cost, batches=False, udf={"Principal SKU Code": f"SK{R.randint(10000,99999)}"}, _per=per, _principal=principals[pi % 4]["name"], _cost=cost)
        items.append(it)
for it in items: c.o["stock_items"].append({k: v for k, v in it.items() if not k.startswith("_")})
openstk = sum(i["opening_qty"] * i["opening_rate"] for i in items); c.ledger("Opening Stock", "Stock-in-Hand", r2(openstk))
# Dr: 420000+85000+1150000+180000+opening stock ; Cr: 2650000+1200000 -> reserve balances
dr = 420000 + 85000 + 1150000 + 180000 + r2(openstk); cr = 2650000 + 1200000; diff = r2(dr - cr)
for l in c.o["ledgers"]:
    if l["name"] == "Opening Stock Adjustment": l["opening"], l["opening_side"] = abs(diff), ("Cr" if diff > 0 else "Dr")
retailers = []
for i in range(160):
    nm = f"{R.choice(LAST)} {R.choice(TRADE)}"
    if nm in c.names: nm += f" {i}"
    reg = R.random() < 0.72; st = "MH" if R.random() < 0.9 else "GJ"
    c.ledger(nm, "Retailers", 0, bill_by_bill=True, credit_days=R.choice([7, 15, 21, 30]), state=STATES[st], gstin=(f"{'27' if st=='MH' else '24'}AAB{R.choice('PFH')}{i:04d}M1Z{R.randint(1,9)}" if reg else ""))
    retailers.append(dict(name=nm, st=st, reg=reg, rep=R.choice(["Salesman - Ravi", "Salesman - Imran", "Salesman - Gopal", "Salesman - Sachin", "Salesman - Tushar"]), bills=[], size=R.choice([1, 1, 2, 3, 5])))
stock = {it["name"]: it["opening_qty"] for it in items}; dmg = {it["name"]: 0 for it in items}
bn = 0; creditn = 0
def tax_lines(base5, base18, intra, side):  # side = -1 for sales (credit), +1 for purchase (debit)
    out = []
    for base, rate in [(base5, 5), (base18, 18)]:
        t = r2(base * rate / 100)
        if not t: continue
        if intra: h = r2(t / 2); out += [(f"{'Output' if side < 0 else 'Input'} CGST {rate/2:g}%", side * h), (f"{'Output' if side < 0 else 'Input'} SGST {rate/2:g}%", side * r2(t - h))]
        else: out.append((f"{'Output' if side < 0 else 'Input'} IGST {rate}%", side * t))
    return out
for y, m in months():
    last = dim(y, m); day = lambda lo=1, hi=None: dt.date(y, m, R.randint(lo, hi or last))
    # purchases from principals (interstate = IGST); restock so sales never run out
    for p in principals:
        mine = [it for it in items if it["_principal"] == p["name"]]
        for _ in range(R.randint(1, 3)):
            dtt = day(1, 25); lines = []; b5 = b18 = 0.0
            for it in R.sample(mine, min(len(mine), R.randint(6, 12))):
                q = R.choice([6, 10, 20, 40]) * it["_per"]; rate = it["_cost"]; amt = r2(q * rate); (b18 if it["gst_rate"] == 18 else (lambda: None)) and None
                if it["gst_rate"] == 18: b18 += amt
                else: b5 += amt
                lines.append(dict(item=it["name"], qty=q, rate=rate, godown="Main Godown", batch="", discount_pct=0)); stock[it["name"]] += q
            intra = p["st"] == "MH"; tx = tax_lines(b5, b18, intra, +1); tot = r2(b5 + b18 + sum(a for _, a in tx)); bn += 1; bill = f"PB-{fy(dtt)}-{bn}"
            ent = [(p["name"], -tot, dict(bill=dict(name=bill, type="New Ref", due_days=21)))] + ([("Purchase - 5% GST", r2(b5))] if b5 else []) + ([("Purchase - 18% GST", r2(b18))] if b18 else []) + tx
            c.v(dtt, "Purchase", ent, p["name"], f"Purchase from {p['name']}", stock=lines, reference=bill); p["bills"].append([bill, tot, dtt])
    # sales to retailers
    for _ in range(R.randint(130, 175)):
        rt = R.choice(retailers); dtt = day(); lines = []; b5 = b18 = 0.0
        for it in R.sample(items, R.randint(2, 7)):
            q = R.choice([1, 2, 3, 6, 12]) * rt["size"] * (it["_per"] // 12 or 1)
            if stock[it["name"]] < q + 10: continue
            rate = r2(it["_cost"] * R.uniform(1.06, 1.14)); disc = R.choice([0, 0, 2, 5]); amt = r2(q * rate * (1 - disc / 100))
            if it["gst_rate"] == 18: b18 += amt
            else: b5 += amt
            lines.append(dict(item=it["name"], qty=q, rate=rate, godown="Main Godown", batch="", discount_pct=disc)); stock[it["name"]] -= q
        if not lines: continue
        intra = rt["st"] == "MH"; tx = tax_lines(b5, b18, intra, -1); gross = r2(b5 + b18 + sum(-a for _, a in tx)); tot = round(gross); ro = r2(tot - gross); bn += 1; bill = f"TI-{fy(dtt)}-{bn}"
        ent = [(rt["name"], tot, dict(bill=dict(name=bill, type="New Ref", due_days=15)))] + ([("Sales - 5% GST", -r2(b5), dict(cost_centres=[dict(name=rt["rep"], amount=-r2(b5))]))] if b5 else []) + ([("Sales - 18% GST", -r2(b18), dict(cost_centres=[dict(name=rt["rep"], amount=-r2(b18))]))] if b18 else []) + tx + ([("Round Off", -ro)] if ro else [])
        c.v(dtt, "Tax Invoice", ent, rt["name"], f"Sale to {rt['name']}", stock=lines, reference=bill, udf={"Route": R.choice(["Nashik Road", "Panchavati", "Satpur", "Sinnar", "Igatpuri", "Dindori"])}); rt["bills"].append([bill, tot, dtt])
    # walk-in cash sales (single daily summary)
    for dd in R.sample(range(1, last + 1), 6):
        it = R.choice(items); q = 24
        if stock[it["name"]] < q + 10: continue
        base = r2(q * it["_cost"] * 1.1); t = r2(base * it["gst_rate"] / 100); h = r2(t / 2); stock[it["name"]] -= q
        c.v(dt.date(y, m, dd), "Tax Invoice", [(CASH, r2(base + t)), ("Cash Sales - Walk-in", -base, dict(cost_centres=[dict(name="Counter Sales", amount=-base)])), (f"Output CGST {it['gst_rate']/2:g}%", -h), (f"Output SGST {it['gst_rate']/2:g}%", -r2(t - h))], "", "Counter sales", stock=[dict(item=it["name"], qty=q, rate=r2(base / q), godown="Main Godown", batch="", discount_pct=0)])
    # receipts from retailers (cash / UPI / bank), some partial; a few advances paid on account
    for rt in retailers:
        for b in list(rt["bills"]):
            if b[2] >= dt.date(y, m, 1) or R.random() > 0.45: continue
            dtt = day(); part = R.random() < 0.2; amt = r2(b[1] * 0.6) if part else b[1]; mode = R.choice([BK, "UPI Collections - HDFC", CASH, CASH])
            c.v(dtt, "Receipt", [(mode, amt), (rt["name"], -amt, dict(bill=dict(name=b[0], type="Agst Ref")))], rt["name"], f"Received against {b[0]}")
            if part: b[1] = r2(b[1] - amt)
            else: rt["bills"].remove(b)
    # returns and schemes
    for _ in range(R.randint(2, 6)):
        rt = R.choice([r for r in retailers if r["bills"]] or retailers)
        if not rt["bills"]: continue
        b = rt["bills"][0]; it = R.choice(items); q = it["_per"]; base = r2(q * it["_cost"] * 1.1); t = r2(base * it["gst_rate"] / 100); h = r2(t / 2); creditn += 1
        if b[1] < base + t + 1 or b[2] >= dt.date(y, m, 1): continue
        dtt = day(); stock[it["name"]] += q
        c.v(dtt, "Credit Note", [(rt["name"], -(base + t), dict(bill=dict(name=b[0], type="Agst Ref"))), ("Sales Returns", base), (f"Output CGST {it['gst_rate']/2:g}%", h), (f"Output SGST {it['gst_rate']/2:g}%", r2(t - h))], rt["name"], f"Goods returned against {b[0]}",
            stock=[dict(item=it["name"], qty=q, rate=r2(base / q), godown="Main Godown", batch="", discount_pct=0)]); b[1] = r2(b[1] - (base + t))
    for _ in range(R.randint(3, 8)):
        rt = R.choice(retailers)
        if not rt["bills"] or rt["bills"][0][2] >= dt.date(y, m, 1): continue
        b = rt["bills"][0]; a = r2(min(b[1] * 0.04, R.choice([250, 500, 1200]))); dtt = day()
        c.v(dtt, "Scheme Credit Note", [(rt["name"], -a, dict(bill=dict(name=b[0], type="Agst Ref"))), ("Scheme Discount Allowed", a)], rt["name"], "Scheme discount on slab achievement"); b[1] = r2(b[1] - a)
    # damaged goods: godown transfer (stock journal) and an occasional write-off
    for it in R.sample(items, 3):
        q = R.choice([6, 12, 24])
        if stock[it["name"]] < q + 10: continue
        stock[it["name"]] -= q; dmg[it["name"]] += q
        c.v(day(), "Stock Journal", [], "", "Damaged in transit moved to damaged godown", stock=[dict(item=it["name"], qty=q, rate=it["_cost"], godown="Main Godown", batch="", direction="out"), dict(item=it["name"], qty=q, rate=it["_cost"], godown="Damaged Godown", batch="", direction="in")])
    # payments to principals (against bills), overheads, bank interest
    for p in principals:
        for b in list(p["bills"]):
            if b[2] >= dt.date(y, m, 1) or R.random() > 0.5: continue
            c.v(day(), "Payment", [(p["name"], b[1], dict(bill=dict(name=b[0], type="Agst Ref"))), (BK, -b[1])], p["name"], f"Paid against {b[0]}"); p["bills"].remove(b)
    for n, lo, hi in [("Godown Rent", 42000, 42000), ("Salaries", 215000, 245000), ("Delivery Fuel & Maintenance", 38000, 62000), ("Electricity", 7000, 16000), ("Telephone", 2500, 3500), ("Office Expenses", 4000, 14000), ("Commission to Salesmen", 30000, 70000), ("Loading & Unloading", 12000, 26000), ("Interest on Cash Credit", 11000, 15000)]:
        a = r2(R.uniform(lo, hi)); c.v(day(2, 9), "Payment", [(n, a), (BK, -a)], "", f"{n} {y}-{m:02d}")
    c.v(day(15, 20), "Contra", [(BK, 150000), (CASH, -150000)], "", "Cash deposited in bank")
    c.v(day(25, 27), "Payment", [("Drawings", 60000), (BK, -60000)], "", "Owner drawings")
    c.v(dt.date(y, m, last), "Journal", [("Damaged Stock Written Off", 0.0)] and [("Damaged Stock Written Off", 2500), ("Bank Charges", 0.0)] and [("Damaged Stock Written Off", 2500), ("Principal Scheme Claims Receivable", -2500)], "", "Provision for damaged goods claim", optional=(m % 2 == 0))
c.o["events"] += [dict(type="edit", target="Tax Invoice", detail="Rates of three SKUs corrected after invoicing in Aug 2026 (credit/debit adjustments follow)"), dict(type="delete", target="Receipt", detail="A receipt recorded in the wrong retailer's ledger deleted in Oct 2026"), dict(type="rename", target=retailers[7]["name"], detail="Shop renamed after ownership change")]
c.finish("fmcg_distributor_1", {"Tax Invoice": "TI", "Purchase": "PU", "Receipt": "RC", "Payment": "PY", "Credit Note": "CN", "Scheme Credit Note": "SC", "Stock Journal": "SJ", "Journal": "JV", "Contra": "CT"},
 "# Shree Sai Distributors (FMCG distributor, Nashik)\nExercises: 4 principals (interstate IGST purchases), 160 retailers (registered and unregistered), 78 SKUs in cases/pieces, two godowns with stock-journal transfers, GST rate split 5/18 with round-off, bill-by-bill with part payments, returns via Credit Note with stock back in, scheme discounts via a custom voucher type, salesmen as cost centres, price levels, custom fields (Principal SKU Code, Route), counter cash sales, optional journals. Stock never goes negative.\n")
