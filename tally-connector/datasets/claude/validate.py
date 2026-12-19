# Checks a company.json against the hard rules of docs/tally-dataset-brief.md. Usage: python validate.py <folder> [...]
import json, sys, collections
def check(path):
    o = json.load(open(path + "/company.json", encoding="utf-8")); bad = []
    led = {l["name"]: l for l in o["ledgers"]}
    if len(led) != len(o["ledgers"]): bad.append("duplicate ledger names")
    opn = sum(l["opening"] * (1 if l["opening_side"] == "Dr" else -1) for l in o["ledgers"])
    if abs(opn) > 0.01: bad.append(f"opening balances off by {opn:.2f}")
    groups = {g["name"] for g in o["groups"]}
    primary = {"Capital Account", "Reserves & Surplus", "Current Assets", "Current Liabilities", "Fixed Assets", "Investments", "Loans (Liability)", "Branch / Divisions", "Suspense A/c", "Misc. Expenses (ASSET)", "Sales Accounts", "Purchase Accounts", "Direct Incomes", "Indirect Incomes", "Direct Expenses", "Indirect Expenses", "Bank Accounts", "Cash-in-Hand", "Sundry Debtors", "Sundry Creditors", "Duties & Taxes", "Provisions", "Stock-in-Hand", "Deposits (Asset)", "Loans & Advances (Asset)", "Bank OD A/c", "Secured Loans", "Unsecured Loans", "Primary"}
    for l in o["ledgers"]:
        if l["group"] not in groups and l["group"] not in primary: bad.append(f"ledger {l['name']}: unknown group {l['group']}")
    items = {i["name"] for i in o["stock_items"]}; gd = {g["name"] for g in o["godowns"]}; cc = {c["name"] for c in o["cost_centres"]}
    vt = {v["name"] for v in o["voucher_types"]}; std = {"Sales", "Purchase", "Receipt", "Payment", "Journal", "Contra", "Credit Note", "Debit Note", "Stock Journal", "Delivery Note", "Receipt Note", "Physical Stock", "Memorandum", "Reversing Journal"}
    nums = collections.Counter(); stock = collections.defaultdict(float)
    for i in o["stock_items"]: stock[(i["name"], "Main Godown")] = i["opening_qty"]
    bills = collections.defaultdict(float); neg = o["company"]["features"].get("negative_stock", False)
    for v in sorted(o["vouchers"], key=lambda v: v["date"]):
        k = (v["type"], v["number"]); nums[k] += 1
        if v["type"] not in std and v["type"] not in vt: bad.append(f"{v['number']}: unknown voucher type {v['type']}")
        if not ("2025-04-01" <= v["date"] <= "2027-03-31"): bad.append(f"{v['number']}: date outside period")
        if v.get("cancelled"): continue
        if abs(sum(e["amount"] for e in v["ledger_entries"])) > 0.006: bad.append(f"{v['number']}: does not balance")
        for e in v["ledger_entries"]:
            if e["ledger"] not in led: bad.append(f"{v['number']}: missing ledger {e['ledger']}")
            for c in e.get("cost_centres", []):
                if c["name"] not in cc: bad.append(f"{v['number']}: missing cost centre {c['name']}")
            b = e.get("bill")
            if b:
                key = (e["ledger"], b["name"])
                if b["type"] == "Agst Ref":
                    if key not in bills: bad.append(f"{v['number']}: bill {b['name']} not created earlier for {e['ledger']}")
                    bills[key] += e["amount"]
                elif b["type"] == "New Ref": bills[key] += e["amount"]
        for s in v.get("stock_entries", []):
            if s["item"] not in items: bad.append(f"{v['number']}: missing item {s['item']}")
            if s.get("godown") and s["godown"] not in gd: bad.append(f"{v['number']}: missing godown {s['godown']}")
            sign = -1 if (v["type"] in ("Sales", "Debit Note") or s.get("direction") == "out") else 1
            stock[(s["item"], s.get("godown", ""))] += sign * s["qty"]
            if stock[(s["item"], s.get("godown", ""))] < -1e-6 and not neg: bad.append(f"{v['number']}: stock of {s['item']} goes negative")
    for k, n in nums.items():
        if n > 1: bad.append(f"duplicate voucher number {k}")
    return o, bad
if __name__ == "__main__":
    for p in sys.argv[1:]:
        o, bad = check(p); print(p, "PASS" if not bad else f"FAIL ({len(bad)})", len(o["vouchers"]), "vouchers")
        for b in bad[:15]: print("  -", b)
