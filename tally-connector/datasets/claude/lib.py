# Shared helpers for the three Claude-built synthetic Tally companies. Standard library only.
import json, os, random, datetime as dt

FIRST = "Aarav Vihaan Aditya Rohan Kabir Arjun Sai Ishaan Vivaan Krish Anaya Diya Myra Aadhya Kiara Saanvi Prisha Riya Meera Tara Nikhil Pranav Suresh Ramesh Mahesh Ganesh Dinesh Rajesh Vijay Sanjay Anil Sunil Prakash Mukesh Kavita Sunita Anita Rekha Geeta Lata Usha Jyoti Pooja Neha Swati Shweta".split()
LAST = "Patil Deshmukh Kulkarni Joshi Shinde Jadhav Pawar More Gaikwad Kamble Sharma Verma Gupta Agarwal Mehta Shah Patel Desai Iyer Nair Reddy Rao Naidu Singh Kumar Yadav Khan Pillai Menon Bhat Hegde Kale Bhosale Chavan Thorat Salunkhe".split()
TRADE = "Traders Enterprises Agencies Stores Mart Associates Trading Co. Brothers & Sons Distributors Emporium Corporation Industries".split()
STATES = {"MH": "Maharashtra", "KA": "Karnataka", "DL": "Delhi", "GJ": "Gujarat", "TN": "Tamil Nadu", "MP": "Madhya Pradesh"}

def d(s): return dt.date.fromisoformat(s)
def r2(x): return round(x + 1e-9, 2)
def fy(date): return f"{date.year % 100:02d}-{(date.year + 1) % 100:02d}" if date.month >= 4 else f"{(date.year - 1) % 100:02d}-{date.year % 100:02d}"
def months(a="2025-04", b="2027-03"):
    y, m = map(int, a.split("-")); y2, m2 = map(int, b.split("-"))
    while (y, m) <= (y2, m2):
        yield y, m
        m += 1
        if m == 13: y, m = y + 1, 1
def dim(y, m): return (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)).day

class Co:
    def __init__(s, name, btype, state, features, seed):
        s.rng = random.Random(seed)
        s.o = dict(company=dict(name=name, business_type=btype, state=state, fy_start="2025-04-01", books_from="2025-04-01", features=features),
                   groups=[], ledgers=[], currencies=[], units=[], stock_groups=[], stock_items=[], godowns=[], cost_centres=[], voucher_types=[],
                   udf_definitions=[], vouchers=[], events=[], gst_setup={}, tds_setup={}, banks=[], employees=[], payroll_runs=[], boms=[], budgets=[],
                   price_levels=[], orders=[], interest_rules=[])
        s.names = set(); s.pending = []
    def group(s, name, parent, nature): s.o["groups"].append(dict(name=name, parent=parent, nature=nature))
    def ledger(s, name, group, opening=0.0, side="Dr", **kw):
        assert name not in s.names, name
        s.names.add(name); s.o["ledgers"].append(dict(name=name, group=group, opening=r2(opening), opening_side=side, state=kw.pop("state", ""), gstin=kw.pop("gstin", ""),
                                                      bill_by_bill=kw.pop("bill_by_bill", False), credit_days=kw.pop("credit_days", 0), udf=kw.pop("udf", {}), **kw))
    def v(s, date, vtype, entries, party="", narr="", **kw):
        # entries: (ledger, amount, extra-dict-or-None); debit positive. Must sum to zero.
        le = [dict(ledger=e[0], amount=r2(e[1]), **(e[2] if len(e) > 2 and e[2] else {})) for e in entries if abs(e[1]) > 0.004]
        assert abs(sum(x["amount"] for x in le)) < 0.006, (vtype, date, sum(x["amount"] for x in le), entries)
        s.pending.append(dict(date=date.isoformat(), type=vtype, number="", party=party, reference=kw.pop("reference", ""), narration=narr,
                              optional=kw.pop("optional", False), cancelled=kw.pop("cancelled", False), ledger_entries=le, stock_entries=kw.pop("stock", []), udf=kw.pop("udf", {}), **kw))
    def person(s):
        r = s.rng; return f"{r.choice(FIRST)} {r.choice(LAST)}"
    def finish(s, folder, prefixes, notes):
        s.pending.sort(key=lambda v: (v["date"], v["type"]))
        c = {}
        for v in s.pending:
            k = (v["type"], fy(d(v["date"]))); c[k] = c.get(k, 0) + 1
            v["number"] = f"{prefixes.get(v['type'], v['type'][:3].upper())}/{fy(d(v['date']))}/{c[k]:05d}"
        s.o["vouchers"] = s.pending
        os.makedirs(folder, exist_ok=True)
        json.dump(s.o, open(os.path.join(folder, "company.json"), "w", encoding="utf-8"), ensure_ascii=False)
        open(os.path.join(folder, "notes.md"), "w", encoding="utf-8").write(notes)
        print(folder, len(s.pending), "vouchers,", len(s.o["ledgers"]), "ledgers")
