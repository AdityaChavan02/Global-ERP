# Brief for AI assistants: build a synthetic Tally company dataset

Paste everything below the line into the AI. Give each AI a different ASSIGNMENT (see the end) so no two overlap.

---

## Your job
Create **synthetic accounting data for TallyPrime (India)** that will be used to test a Tally-to-cloud connector. All names, GSTINs, PANs, phone numbers, bank accounts and addresses must be **invented**: no real person, company or number. Use obviously fake-but-valid-looking formats (for example GSTIN-like `27AAAAA0000A1Z5` patterns with made-up letters).

Produce **5 different companies of the business type you are assigned**. They must differ from each other in size, setup and behaviour (one small and tidy, one large, one messy, one using many Tally features, one with an unusual structure). Do NOT write 5 copies with different names.

## Deliver (one folder per company)
```
<your-ai-name>/<business_type>_<1..5>/
  company.json      the dataset in the exact format below
  generator.py      the script that produced company.json (plain Python 3, standard library only, fixed random seed)
  notes.md          what is unusual about this company and which Tally features / edge cases it exercises
```
Write a script and run it. Do not type thousands of vouchers by hand. If you cannot run code, deliver `generator.py` and say so.

## Volume
- Period: **24 months** (financial years 2025-26 and 2026-27, from 1 Apr 2025).
- Vouchers: at least **1,500** for a small company, **5,000+** for a large one. One of the five must have **20,000+**.
- Masters: realistic counts for the business (a trading firm: 100+ ledgers; a law firm: far fewer stock items, none is fine).

## Format of company.json
```json
{
  "company":   { "name": "", "business_type": "", "state": "", "fy_start": "2025-04-01", "books_from": "2025-04-01",
                 "features": { "gst": true, "tds": false, "inventory": true, "batches": false, "godowns": false, "cost_centres": false,
                               "multi_currency": false, "interest": false, "budgets": false, "payroll": false, "bom": false,
                               "bill_by_bill": true, "price_levels": false, "order_processing": false } },
  "groups":    [ { "name": "", "parent": "", "nature": "Asset|Liability|Income|Expense" } ],
  "ledgers":   [ { "name": "", "group": "", "opening": 0.00, "opening_side": "Dr|Cr", "state": "", "gstin": "", "bill_by_bill": false,
                   "credit_days": 0, "udf": {} } ],
  "currencies":[ { "symbol": "", "name": "", "rate_to_inr": 0.0 } ],
  "units":     [ { "name": "", "decimals": 0 } ],
  "stock_groups":[ { "name": "", "parent": "" } ],
  "stock_items": [ { "name": "", "group": "", "unit": "", "hsn": "", "gst_rate": 0, "opening_qty": 0, "opening_rate": 0, "batches": false, "udf": {} } ],
  "godowns":   [ { "name": "" } ],
  "cost_centres": [ { "name": "", "category": "" } ],
  "voucher_types":[ { "name": "", "parent": "Sales|Purchase|Receipt|Payment|Journal|Contra|Credit Note|Debit Note|..." } ],
  "udf_definitions": [ { "object": "Voucher|Ledger|StockItem", "field": "", "type": "text|number|date|logical" } ],
  "vouchers":  [ {
      "date": "YYYY-MM-DD", "type": "Sales", "number": "", "party": "", "reference": "", "narration": "",
      "optional": false, "cancelled": false,
      "ledger_entries": [ { "ledger": "", "amount": 0.00, "bill": { "name": "", "type": "New Ref|Agst Ref|On Account", "due_days": 0 },
                            "cost_centres": [ { "name": "", "amount": 0.00 } ] } ],
      "stock_entries":  [ { "item": "", "qty": 0, "rate": 0, "godown": "", "batch": "", "discount_pct": 0 } ],
      "udf": {}
  } ],
  "events": [ { "type": "edit|delete|rename|backdate", "target": "", "detail": "" } ],

  "gst_setup":   { "registration_type": "Regular|Composition|Unregistered", "gstin": "", "e_invoice": false, "reverse_charge_cases": false },
  "tds_setup":   { "tan": "", "sections": [ { "section": "194C", "nature": "", "rate_individual": 1.0, "rate_company": 2.0, "threshold": 30000 } ] },
  "banks":       [ { "ledger": "", "bank_name": "", "account_type": "Current|Savings|OD|CC|Loan", "ifsc": "", "account_no": "", "od_limit": 0 } ],
  "employees":   [ { "id": "", "name": "", "department": "", "designation": "", "joined": "YYYY-MM-DD", "pay_structure": [ { "head": "", "type": "Earning|Deduction|Employer", "amount_or_pct": 0 } ] } ],
  "payroll_runs":[ { "month": "2026-04", "attendance": [ { "employee_id": "", "present": 0, "absent": 0, "leave": 0, "overtime_hours": 0 } ], "net_payable_total": 0.00 } ],
  "boms":        [ { "product": "", "components": [ { "item": "", "qty": 0 } ], "by_products": [ { "item": "", "qty": 0 } ] } ],
  "budgets":     [ { "ledger_or_group": "", "period": "2025-26", "amount": 0.00 } ],
  "price_levels":[ { "name": "", "item_prices": [ { "item": "", "from": "YYYY-MM-DD", "rate": 0 } ] } ],
  "orders":      [ { "kind": "Sales Order|Purchase Order", "date": "", "number": "", "party": "", "lines": [ { "item": "", "qty": 0, "rate": 0, "due": "" } ], "closed": false } ],
  "interest_rules": [ { "ledger": "", "rate_pct": 0, "basis": "Simple|Compound", "from_days": 0 } ]
}
```

Voucher fields to add when relevant (leave out otherwise):
- GST: `"place_of_supply"`, `"gst_registration_type"`, `"reverse_charge": true|false`, `"hsn_lines"`, and the tax ledger entries (CGST, SGST, IGST, Cess, round off) as ordinary `ledger_entries`.
- TDS: `"tds": { "section": "", "party_pan": "", "tds_amount": 0.00 }`.
- Foreign currency: `"currency": "USD"`, `"forex_rate": 83.2`, and on each entry `"forex_amount"`.
- Bank: on receipt / payment / contra, `"instrument": { "mode": "Cheque|NEFT|RTGS|UPI|Cash", "number": "", "date": "", "cleared_on": "" }` (leave `cleared_on` empty for uncleared).
- Order links: `"order_ref"` pointing at an entry in `orders`; delivery/receipt notes use the voucher types "Delivery Note" and "Receipt Note".
- Manufacturing and transfers: Stock Journal (`stock_entries` with `"direction": "in|out"`), Manufacturing Journal (consumption and production), godown transfers, and Physical Stock vouchers.
- Memorandum and Reversing Journal vouchers (they do not hit the books; mark them with their type).

Cover every section that fits the business; if a section does not apply, write an empty list. Do not invent a feature the business would never use. Business types that keep their books differently (a bank, an NBFC, a law firm, a trust, a co-operative society, a stock broker) must use their real chart of accounts: for example a law firm has client money (trust) ledgers and WIP, a bank has deposits, loans and interest, a broker has client ledgers and margin accounts.

### Hard rules (data failing these is rejected)
1. Every voucher's `ledger_entries` amounts sum to **0.00** (debit is positive, credit is negative). Amounts have at most 2 decimals.
2. Every ledger, stock item, godown, cost centre, currency and voucher type used in a voucher exists in the masters.
3. Voucher dates fall within the period; numbers are unique per voucher type.
4. A sales/purchase voucher with stock has its stock lines consistent with its party and tax ledgers (GST split: CGST+SGST in-state, IGST out of state).
5. `Agst Ref` bills must refer to a bill created earlier for the same party.
6. Names are unique within their kind. No real-world identifiers.

## Realism and variety (this is what makes the data useful)
Include, as fits the business: seasonality, round-off, part payments, advances, credit and debit notes, bank charges, interest, depreciation and year-end journals, opening-balance mismatches handled the way a real accountant would, long and short narrations, special characters and Hindi/Marathi/Gujarati text in names and narrations, very long ledger names, duplicate-looking names ("Sharma Traders" vs "Sharma Trading Co."), ledgers with no group nesting depth and ones nested 4 levels deep, optional and cancelled vouchers, backdated entries, vouchers edited or deleted later (record these under `events`), a ledger renamed mid-year, a change of financial year, zero-value vouchers, and negative stock.

`notes.md` must list the Tally features and odd cases this company exercises, in plain words.

## Check your own work before delivering
Write a second script, `validate.py`, in each folder. It reads `company.json` and prints PASS or the list of failures for the hard rules above (balance, missing masters, duplicate names/numbers, dates in the period, GST split, bills referring to earlier bills, stock not going below zero unless you declared negative stock). Run it. Do not deliver a company that fails.

## Technical details
- Files are UTF-8, JSON with no comments and no trailing commas, dates ISO (`YYYY-MM-DD`), money as numbers with up to 2 decimals (never strings), quantities up to 3 decimals.
- Keep each `company.json` under about 150 MB. If a company would be bigger, split `vouchers` into `vouchers_01.json`, `vouchers_02.json` and say so in `notes.md`.
- Tally's educational edition only accepts voucher dates on the 1st, 2nd and last day of a month. Generate realistic dates anyway; they are adjusted at loading time.
- If you cannot run code, say so in `notes.md` and deliver the generator script plus a small sample (50 vouchers) so the format can be checked.

## Do not
- Do not copy the structure of the example. Invent the chart of accounts the way that business really keeps it.
- Do not reuse names, amounts or patterns across the five companies.
- Do not include real data of any kind.

## ASSIGNMENT
Your assignment number is given below the line "MY ASSIGNMENT". Build **exactly the 5 company profiles listed under that number** (do not swap them for others). Use the profile as a starting point, then invent the rest: company name, city, owners, chart of accounts, customers, suppliers, banks, employees, products. Where a profile names a Tally feature, the company must really use it throughout the data.

Every company, whatever the profile, must also vary on these axes so that no two companies feel alike:
- **Size:** annual turnover from about Rs 40 lakh to Rs 500 crore.
- **Tidiness:** from a careful accountant to a messy owner-operator (typos in names, entries on the wrong ledger then fixed by journals, bills never settled).
- **Tally habits:** some use bill-by-bill and cost centres, some use plain ledgers only, some use a few voucher types, some invent many custom ones.
- **State and GST:** at least two companies in your set are in different states; include interstate trade (IGST), unregistered buyers, and a composition-scheme or unregistered company where it fits.
- **Time:** one company starts a new business mid-period (few opening balances), one has large legacy opening balances.

### Assignments (one number per AI)

**1. Manufacturing - engineering and metal**
1a. Auto-component maker, 120 employees, bills of materials, job-work in and out, batches, godowns per plant.
1b. Fabrication workshop (steel structures), made-to-order, cost centres per project, heavy purchases of raw steel by weight.
1c. Foundry with scrap and by-products, power and fuel costs, MSME vendors with delayed payments.
1d. Machine-tool maker that exports 40 percent: multi-currency invoices, EPCG/duty entries, forex gain/loss.
1e. Tiny tooling shop run by two partners: cash heavy, few ledgers, composition-scheme-like simplicity, many personal expenses mixed in.

**2. Manufacturing - consumer and process**
2a. Packaged-food maker with batches, expiry, schemes and discounts, super-stockists.
2b. Textile mill (yarn to fabric) with unit conversion (kg, metres, bales) and waste.
2c. Chemicals company: hazardous-goods handling, drums and kilolitre units, excise-like cesses, long credit.
2d. Pharma contract manufacturer: batch-wise costing, quality rejects, loan-licence principals.
2e. Furniture maker (small): customer advances, made-to-order, wood by cubic feet, seasonal.

**3. Trading and distribution**
3a. FMCG distributor with schemes, claims from principal, salesmen as cost centres, thousands of retailers.
3b. Pharma wholesaler: batches and expiry, return of expired goods, cold-chain godowns.
3c. Hardware and building-materials trader: many units, weighted-average prices, cash discount, dealer rates (price levels).
3d. Electronics importer-trader: foreign purchases, landed cost, warranty returns, EMI sales.
3e. Kirana wholesaler: cash and UPI, no GST registration, thousands of tiny sales, stock never fully reconciled.

**4. Retail, e-commerce, hospitality**
4a. Fashion retail chain, 8 branches as cost centres or godowns, inter-branch transfers, gift cards, returns.
4b. Online seller across marketplaces: marketplace commissions, TCS, settlement receipts, returns and chargebacks.
4c. Restaurant group with 4 outlets: daily sales summaries, wastage, delivery-app commissions, tips.
4d. Hotel: room revenue, advance bookings, GST slabs by tariff, travel-agent commissions.
4e. Jewellery shop: gold in grams and weight loss (wastage), old-gold exchange, making charges, hallmarking.

**5. Construction, EPC and real estate**
5a. Civil contractor: running bills, retention money, mobilisation advance, TDS deducted by clients, sub-contractors.
5b. EPC firm with multiple projects: project-wise cost centres, work-in-progress, bank guarantees, back-to-back orders.
5c. Real-estate developer: customer instalments linked to construction stages, land purchase, booking cancellations and refunds.
5d. Interior-design firm: project advances, vendor payments, retention, small team.
5e. Housing society / RWA (non-profit): maintenance dues, sinking fund, member ledgers, penalties for late payment.

**6. Professional firms and services**
6a. Law firm: client money (trust) ledgers, disbursements recoverable, work-in-progress, counsel fees, retainers.
6b. Chartered-accountancy firm: client billing by assignment, out-of-pocket reimbursements, TDS on professional fees, staff payroll.
6c. IT services company: foreign-currency invoices, SEZ/export of services, employees with ESI/PF/PT, bench costs, cost centres per client.
6d. Architecture and consulting firm: milestone billing, retention, sub-consultants, project cost centres.
6e. Hospital / diagnostic centre: patient billing, insurance and TPA receivables, doctor fee sharing, consumables stock.

**7. Banks, finance and insurance**
7a. Urban co-operative bank (its own books): member deposits, loans, interest accrual, NPA provisioning, share capital.
7b. NBFC: loans disbursed, EMI collections, interest income, processing fees, borrowings, co-lending partners.
7c. Microfinance institution: group loans, weekly collections, many tiny accounts, field-staff cost centres.
7d. Insurance agency: commission income by insurer, premium collected on behalf, renewals, TDS on commission.
7e. Stock-broking firm: client ledgers with margins and settlements, brokerage, exchange charges, proprietary trading account.

**8. Education, non-profit, religious and public bodies**
8a. School trust: fees by class and term, scholarships, fixed deposits, grants, restricted funds.
8b. NGO with foreign contribution and domestic grants: project-wise restricted funds, FCRA-style bank, utilisation.
8c. Temple / religious trust: donations in cash and kind, festival income and expenses, gold and silver stock, FDs.
8d. Educational coaching institute: fees in instalments, refunds, faculty payments, branch centres.
8e. Sports club or association: membership dues, event income, sponsorships, grants.

**9. Transport, logistics, agriculture, energy**
9a. Transport company with 60 trucks: trip-wise income and expenses, fuel cards, driver advances, vehicle cost centres, maintenance.
9b. Freight forwarder / customs broker: pure-agent disbursements, reimbursements, multi-currency, per-shipment profit.
9c. Dairy cooperative / agri-processing: daily milk procurement from farmers, payments by fat/SNF, seasonal, subsidies.
9d. Cold storage and warehousing: storage rent per bag, advances against stock, interest on loans to farmers.
9e. Solar installer / energy services: projects, subsidies, retention, equipment imports, AMC contracts.

**10. Exporters, importers and unusual structures**
10a. Garment exporter: LUT, packing credit, export incentives, forex receipts, bank charges, drawback.
10b. Merchant importer of bulk commodities: letters of credit, bills of entry, forward contracts, large forex swings.
10c. Group of 3 related companies with inter-company loans and mirrored entries (each company is its own folder).
10d. Partnership firm with capital and current accounts per partner, interest on capital, profit sharing, drawings.
10e. Proprietor-run business with owner's personal expenses mixed in, split by journals at year end.

**11. Heavy Tally-feature stress companies (not a business type: a feature type)**
11a. Uses every inventory feature: batches, expiry, godowns, BOM, price levels, rejections, stock journals, physical stock.
11b. Uses cost centres and cost categories everywhere, with allocation percentages and re-allocation journals.
11c. Uses order processing: sales and purchase orders, partial deliveries, open and closed orders, order-linked invoices.
11d. Uses payroll fully: employees, pay heads, attendance types, monthly runs, PF, ESI, PT, TDS on salary, loans to staff, full-and-final.
11e. Uses custom fields everywhere (on vouchers, ledgers, stock items), many custom voucher types and numbering series, multiple price lists.

**12. Data-quality and migration nightmares**
12a. Company whose books were migrated from Excel: opening balances do not tally, suspense ledgers, hundreds of "Misc" entries.
12b. Company that changed its name and GSTIN mid-period, with ledgers renamed and merged.
12c. Company with heavy back-dating, deletions and edits after month-end (log them in `events`).
12d. Company with a very large number of tiny vouchers (30,000+): daily cash sales, per-bill entries.
12e. Company with weird text: names in Hindi, Marathi, Gujarati and Tamil, symbols, very long names, narrations that look like XML or SQL.

---

## MY ASSIGNMENT
Assignment number: **<replace with a number from 1 to 12>**
Folder name prefix (your AI's name): **<replace, for example claude, gemini, gpt, grok>**
