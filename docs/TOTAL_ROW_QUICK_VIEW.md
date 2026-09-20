# Total Estimated Cost Row - Quick View

## What Changed

### Air Freight Form

**BEFORE:**
```
Row with multiple fields:
TOTAL AIR FREIGHT COST | Currency Dropdown | Total USD | Total INR | Amount(INR) | Remarks
```

**AFTER:**
```
Single focused row:
TOTAL ESTIMATED COST (INR)          [Amount: 415,000.00]
```

---

### Ocean Freight Form

**BEFORE:**
```
Row with multiple fields:
TOTAL ESTIMATED COST | Currency | Rate | Qty | Amount(INR) | Container | Per Unit | Validity | Remarks
```

**AFTER:**
```
Single focused row:
TOTAL ESTIMATED COST (INR)          [Amount: 415,000.00]
```

---

## Visual Layout

### Air Freight Total Row
```
┌─────────────────────────────────────────────────────────────────────┐
│ TOTAL ESTIMATED COST (INR)                          │ 415,000.00  │
└─────────────────────────────────────────────────────────────────────┘
└─── Spans 9 columns ──────────────────────────────────┴──Amount Only──┘
```

### Ocean Freight Total Row
```
┌─────────────────────────────────────────────────────────────────────┐
│ TOTAL ESTIMATED COST (INR)                          │ 415,000.00  │
└─────────────────────────────────────────────────────────────────────┘
└─── Spans 9 columns ──────────────────────────────────┴──Amount Only──┘
```

---

## Example Totals

### Scenario 1: Air Freight
```
Charges:
1. Air Freight Rate (100 USD)      → Amount: 8,300 INR
2. Fuel Surcharge (15 USD)         → Amount: 1,245 INR
3. Documentation (1,000 INR)       → Amount: 1,000 INR

TOTAL ESTIMATED COST (INR)         → 10,545.00 INR
```

### Scenario 2: Ocean Freight
```
Charges:
1. Base Ocean Freight (100 USD)    → Amount: 8,300 INR
2. BAF Surcharge (15 USD)          → Amount: 1,245 INR
3. Documentation (1,000 INR)       → Amount: 1,000 INR

TOTAL ESTIMATED COST (INR)         → 10,545.00 INR
```

---

## Key Features

✅ **Single Row Focus** - Only shows total amount
✅ **Auto-Calculated** - Updates when row amounts change
✅ **In INR Only** - No currency conversion confusion
✅ **Clear Label** - "TOTAL ESTIMATED COST (INR)"
✅ **Decimal Format** - Always 2 decimal places
✅ **Read-Only** - Cannot be manually edited
✅ **White Text** - Bold white text on dark background

---

## Removed Fields from Total Row

| Field | Removed From | Reason |
|-------|--------------|--------|
| Currency Selector | Both | Amount already in INR |
| Rate Field | Ocean | Redundant in total |
| Total USD | Air Freight | Already converted to INR |
| Total INR | Air Freight | Only showing Amount |

---

## Amount Calculation

**Formula:**
```
Total Amount (INR) = Sum of all row amounts
```

**Each Row Amount:**
```
Row Amount (INR) = Qty × Rate (INR)
```

**Example:**
```
Row 1: 100 × 8,300 = 830,000 INR
Row 2: 50  × 1,245 = 62,250 INR
Row 3: 1   × 1,000 = 1,000 INR
                    ─────────────
TOTAL:              893,250 INR
```

---

## Use Cases

### Before Submission
```
User enters charges for each service
↓
Amount auto-calculates for each row
↓
TOTAL ESTIMATED COST (INR) shows running total
↓
User can review and submit
```

### After Submission
```
Form is in VIEW mode
↓
Total row shows the final total amount
↓
User can see the complete cost estimate
↓
No editing possible
```

---

## Data Submitted

The form still submits all individual amounts:

```json
{
  "charges": [
    { "sno": 1, "amount": "830,000.00" },
    { "sno": 2, "amount": "62,250.00" },
    { "sno": 3, "amount": "1,000.00" }
  ],
  "totalAmount": "893,250.00"
}
```

Backend validates:
- Total = Sum of all amounts
- All amounts are numeric and positive

---

## Status

✅ **Air Freight Form** - Updated & Tested
✅ **Ocean Freight Form** - Updated & Tested
✅ **Build** - Successful
✅ **Ready** - Production

---

**Last Updated:** June 15, 2026
