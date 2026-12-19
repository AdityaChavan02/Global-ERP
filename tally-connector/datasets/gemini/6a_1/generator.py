import json, os, random
from datetime import date, timedelta
def L(n,g,o,s,st,gst="",bb=False,cd=0): return {"name":n,"group":g,"opening":o,"opening_side":s,"state":st,"gstin":gst,"bill_by_bill":bb,"credit_days":cd,"udf":{}}
def build_dataset(total_vouchers=1800, seed=601):
    rng=random.Random(seed)
    clients=[("Kaveri Polymer Works Ltd","Maharashtra","27AAACK4102F1Z9",145000.0),("Narmada Logistics Pvt Ltd","Gujarat","24AABCN7721K1Z2",88000.0),("Indrayani Agro Exports Ltd","Maharashtra","27AAACI9920M1Z4",64000.0),("Malwa Precision Castings","Madhya Pradesh","23AABCM1184P1Z1",0.0),("Konkan Coastal Infra LLP","Goa","30AAFCK5510Q1Z8",42000.0)]
    M="Maharashtra"
    ledgers=[L(c[0],"Sundry Debtors",c[3],"Dr",c[1],c[2],True,30) for c in clients]+[
     L("Adv. Siddharth Gokhale (Counsel)","Sundry Creditors",52000.0,"Cr",M,"",True,15),L("Adv. Meera Kulkarni (Counsel)","Sundry Creditors",25000.0,"Cr",M,"",True,15),
     L("Client Trust Escrow - Kaveri","Client Trust Liabilities",250000.0,"Cr",M),L("Work In Progress - Litigation","Unbilled WIP & Disbursements",190000.0,"Dr",M),L("Recoverable Court Disbursements","Unbilled WIP & Disbursements",34000.0,"Dr",M),
     L("Retainer & Advisory Fees","Legal Fees & Retainers",0.0,"Cr",M),L("Litigation & Appearance Fees","Legal Fees & Retainers",0.0,"Cr",M),L("Senior Counsel Fees","Counsel & Chamber Expenses",0.0,"Dr",M),
     L("CGST Output","Duties & Taxes",0.0,"Cr",M),L("SGST Output","Duties & Taxes",0.0,"Cr",M),L("IGST Output","Duties & Taxes",0.0,"Cr",M),L("TDS Payable - 194J","Duties & Taxes",5200.0,"Cr",M),L("Round Off","Indirect Expenses",0.0,"Dr",M),L("Partners Capital","Capital Account",850800.0,"Cr",M),L("Sahyadri Co-op Bank Current","Bank Accounts",620000.0,"Dr",M)]
    start=date(2025,4,1); dates=sorted((start+timedelta(days=rng.randint(0,729))).isoformat() for _ in range(total_vouchers))
    open_bills={c[0]:[] for c in clients}; vouchers=[]; counters={"Sales":1,"Receipt":1,"Payment":1,"Journal":1}
    for idx,dt in enumerate(dates):
        mn=int(dt[5:7]); sm=1.35 if mn in (3,9,12) else 1.0
        vtype=rng.choices(["Sales","Receipt","Payment","Journal"],weights=[.35,.30,.20,.15])[0]
        if vtype=="Receipt" and not any(open_bills.values()): vtype="Sales"
        num=f"{vtype[:3].upper()}-{counters[vtype]:05d}"; counters[vtype]+=1
        if vtype=="Sales":
            cname,cstate,cgstin,_=rng.choice(clients); base=round(rng.uniform(25000,180000)*sm,2); bill=f"BILL-{counters['Sales']:05d}"; open_bills[cname].append(bill)
            if cstate=="Maharashtra":
                tax=round(base*.09,2); total=round(base+2*tax,2); e=[{"ledger":cname,"amount":total,"bill":{"name":bill,"type":"New Ref","due_days":30}},{"ledger":"Retainer & Advisory Fees","amount":-base},{"ledger":"CGST Output","amount":-tax},{"ledger":"SGST Output","amount":-tax}]
            else:
                ig=round(base*.18,2); total=round(base+ig,2); e=[{"ledger":cname,"amount":total,"bill":{"name":bill,"type":"New Ref","due_days":30}},{"ledger":"Litigation & Appearance Fees","amount":-base},{"ledger":"IGST Output","amount":-ig}]
            vouchers.append({"date":dt,"type":"Sales","number":num,"party":cname,"reference":f"MAT-{idx+1}","narration":f"Legal billing for {cname}","optional":False,"cancelled":False,"place_of_supply":cstate,"gst_registration_type":"Regular" if cgstin else "Unregistered","ledger_entries":e,"stock_entries":[],"udf":{}})
        elif vtype=="Receipt":
            cname=rng.choice([k for k,v in open_bills.items() if v]); bill=open_bills[cname].pop(0); amt=round(rng.uniform(15000,95000),2)
            vouchers.append({"date":dt,"type":"Receipt","number":num,"party":cname,"reference":f"UTR-{idx+1}","narration":f"Client settlement for {bill}","optional":False,"cancelled":False,"instrument":{"mode":"NEFT","number":f"NEFT{10000+idx}","date":dt,"cleared_on":dt},"ledger_entries":[{"ledger":"Sahyadri Co-op Bank Current","amount":amt},{"ledger":cname,"amount":-amt,"bill":{"name":bill,"type":"Agst Ref","due_days":0}}],"stock_entries":[],"udf":{}})
        elif vtype=="Payment":
            counsel=rng.choice(["Adv. Siddharth Gokhale (Counsel)","Adv. Meera Kulkarni (Counsel)"]); gross=round(rng.uniform(10000,60000),2); tds=round(gross*.10,2); net=round(gross-tds,2)
            vouchers.append({"date":dt,"type":"Payment","number":num,"party":counsel,"reference":f"FEE-{idx+1}","narration":f"Counsel fee payment net of TDS to {counsel}","optional":False,"cancelled":False,"tds":{"section":"194J","party_pan":"AAAPG4490L","tds_amount":tds},"instrument":{"mode":"NEFT","number":f"BANK{20000+idx}","date":dt,"cleared_on":dt},"ledger_entries":[{"ledger":"Senior Counsel Fees","amount":gross},{"ledger":"Sahyadri Co-op Bank Current","amount":-net},{"ledger":"TDS Payable - 194J","amount":-tds}],"stock_entries":[],"udf":{}})
        else:
            amt=round(rng.uniform(5000,40000),2)
            vouchers.append({"date":dt,"type":"Journal","number":num,"party":"","reference":f"WIP-{idx+1}","narration":"WIP accrual / recoverable filing disbursement adjustment","optional":False,"cancelled":False,"ledger_entries":[{"ledger":"Work In Progress - Litigation","amount":amt},{"ledger":"Recoverable Court Disbursements","amount":-amt}],"stock_entries":[],"udf":{}})
    return {"company":{"name":"Deshmukh & Associates Advocates LLP","business_type":"Law Firm","state":M,"fy_start":"2025-04-01","books_from":"2025-04-01","features":{"gst":True,"tds":True,"inventory":False,"cost_centres":True,"bill_by_bill":True}},
     "groups":[{"name":"Client Trust Liabilities","parent":"Current Liabilities","nature":"Liability"},{"name":"Unbilled WIP & Disbursements","parent":"Current Assets","nature":"Asset"},{"name":"Legal Fees & Retainers","parent":"Direct Incomes","nature":"Income"},{"name":"Counsel & Chamber Expenses","parent":"Indirect Expenses","nature":"Expense"}],
     "ledgers":ledgers,"currencies":[],"units":[],"stock_groups":[],"stock_items":[],"godowns":[],"cost_centres":[],"voucher_types":[{"name":n,"parent":n} for n in ("Sales","Receipt","Payment","Journal")],"udf_definitions":[],"vouchers":vouchers,"events":[],"gst_setup":{"registration_type":"Regular","gstin":"27AAADK9102R1Z3"},"tds_setup":{"sections":[{"section":"194J","rate_company":10.0}]},"banks":[],"employees":[],"payroll_runs":[],"boms":[],"budgets":[],"price_levels":[],"orders":[],"interest_rules":[]}
if __name__=="__main__":
    d=build_dataset(); json.dump(d,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"company.json"),"w",encoding="utf-8"),ensure_ascii=False); print(len(d["vouchers"]))
