# Packing & Labelling Form - Quick Reference

## What Changed

### Before
```
Rate (INR) | Qty / Duration | Amount (INR)
  500      |      5         |    ???
```

### After
```
Rate (INR) | Qty | Duration | Amount (INR)
  500      | 100 |    5     | 10,000 (auto-calc)
           [NEW] [NEW]      Rate×Qty/Duration
```

---

## Formula

```
Amount (INR) = (Rate × Qty) / Duration
```

**Example:**
- Rate = 500 INR
- Qty = 100
- Duration = 5
- Amount = (500 × 100) / 5 = **10,000 INR**

---

## Sections Updated

### Section F1: Packing & Labelling Charges
- Rate (INR) - the base rate
- Qty - quantity/volume/hours
- Duration - time period/project
- Amount (INR) - auto-calculated

### Section F2: Warehouse Charges
- Same structure as F1
- Rate (INR), Qty, Duration, Amount (INR)

---

## How to Use

### Step 1: Enter Rate
```
Rate (INR): [500] ← Enter base rate
```

### Step 2: Enter Qty
```
Qty: [100] ← Enter quantity
```

### Step 3: Enter Duration
```
Duration: [5] ← Enter duration/period
```

### Step 4: Amount Auto-Calculates
```
Amount (INR): [10000.00] ← Auto-calculated, read-only
```

---

## Real-World Examples

### Example 1: Packing Labor (Per Hour)
```
Charge: Packing Labor
Rate (INR): 250 (per hour)
Qty: 80 (hours of labor)
Duration: 1 (project)
Amount = (250 × 80) / 1 = 20,000 INR
```

### Example 2: Storage (Per Month)
```
Charge: Storage Rent
Rate (INR): 50 (per sq.ft per month)
Qty: 2,000 (sq.ft)
Duration: 6 (months)
Amount = (50 × 2,000) / 6 = 16,666.67 INR
```

### Example 3: Handling (Per Package)
```
Charge: Handling Charges
Rate (INR): 100 (per package)
Qty: 1,000 (packages)
Duration: 1 (shipment)
Amount = (100 × 1,000) / 1 = 100,000 INR
```

---

## Key Features

✅ **Auto-Calculation** - Amount updates automatically
✅ **Real-Time Updates** - Changes instantly when you type
✅ **Read-Only Amount** - Cannot manually edit calculated value
✅ **Visual Indication** - Blue background shows auto-calculated field
✅ **Total Calculation** - Sums all amounts in section
✅ **Error Prevention** - Handles division by zero

---

## Field Details

| Field | Type | Example | Notes |
|-------|------|---------|-------|
| Rate (INR) | Number | 500 | Base rate for the charge |
| Qty | Number | 100 | Quantity/volume/count |
| Duration | Number | 5 | Time period/duration |
| Amount (INR) | Read-Only | 10000.00 | Auto-calculated |

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Amount not updating | Verify Rate, Qty, Duration have values |
| Amount is 0 | Check if Duration is 0 (should default to 1) |
| Can't edit Amount | Amount is read-only (auto-calculated) |
| Total not updating | Submit or refresh form |

---

## Table Structure

### F1: Packing & Labelling Charges
```
S.No | Charge Head | Unit | Rate (INR) | Qty | Duration | Amount (INR)
  1  | Packing ... | Per  |    500     | 100 |    5     |  10,000.00
     |             | KG   |            |     |          | [Auto-Calc]
```

### F2: Warehouse Charges
```
S.No | Charge Head | Unit | Rate (INR) | Qty | Duration | Amount (INR)
  1  | Storage ... | Per  |     50     |2000 |    6     |  16,666.67
     |             | Sqft |            |     |          | [Auto-Calc]
```

---

## Calculation Flow

```
Enter Rate
    ↓
Enter Qty
    ↓
Enter Duration
    ↓
Amount = (Rate × Qty) / Duration
    ↓
Amount (INR) updates automatically
    ↓
Total recalculates
```

---

## Tips & Best Practices

1. **Always Enter Duration** - Defaults to 1 if not entered
2. **Check Your Math** - Verify calculations make sense
3. **Use Consistent Units** - Rate, Qty, Duration should be in compatible units
4. **Review Total** - Check total amount is reasonable
5. **Submit Early** - Save your data frequently

---

## Common Use Cases

### Storage Charges (Monthly)
```
Rate: INR per sq.ft per month
Qty: Total sq.ft needed
Duration: Number of months
→ Total monthly storage cost
```

### Labor Charges (Hourly)
```
Rate: INR per hour
Qty: Number of hours
Duration: Number of projects/days
→ Total labor cost
```

### Per-Unit Charges
```
Rate: INR per unit
Qty: Number of units
Duration: 1 (flat rate)
→ Total unit cost
```

---

## Build Status

✅ Build Successful
✅ No Errors
✅ Ready for Production

---

**Last Updated:** June 15, 2026
**Status:** Production Ready
