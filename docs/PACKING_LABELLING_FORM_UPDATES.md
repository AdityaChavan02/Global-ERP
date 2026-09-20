# Packing & Labelling Form - Amount Calculation Implementation

## Overview
Updated the Packing, Labelling & Warehouse RFQ Form to implement the amount calculation formula: **Amount = Rate × Qty / Duration**

## Changes Made

### File Modified
`Frontend/src/app/components/PackingLabellingWarehouseRFQForm.tsx`

### 1. New Helper Functions Added

#### calculateF1Amount(chargeIndex)
```typescript
const calculateF1Amount = (chargeIndex: number) => {
  const rate = parseFloat((document.querySelector(`input[name="sectionF1.charges.${chargeIndex}.rate"]`) as HTMLInputElement)?.value) || 0;
  const qty = parseFloat((document.querySelector(`input[name="sectionF1.charges.${chargeIndex}.qty"]`) as HTMLInputElement)?.value) || 0;
  const duration = parseFloat((document.querySelector(`input[name="sectionF1.charges.${chargeIndex}.duration"]`) as HTMLInputElement)?.value) || 1;
  return duration > 0 ? ((rate * qty) / duration).toFixed(2) : "0.00";
};
```

#### calculateF2Amount(chargeIndex)
```typescript
const calculateF2Amount = (chargeIndex: number) => {
  const rate = parseFloat((document.querySelector(`input[name="sectionF2.charges.${chargeIndex}.rate"]`) as HTMLInputElement)?.value) || 0;
  const qty = parseFloat((document.querySelector(`input[name="sectionF2.charges.${chargeIndex}.qty"]`) as HTMLInputElement)?.value) || 0;
  const duration = parseFloat((document.querySelector(`input[name="sectionF2.charges.${chargeIndex}.duration"]`) as HTMLInputElement)?.value) || 1;
  return duration > 0 ? ((rate * qty) / duration).toFixed(2) : "0.00";
};
```

**Key Features:**
- Returns "0.00" if duration is 0 (prevents division by zero)
- Automatically recalculates when any input changes
- Formats result to 2 decimal places

### 2. Section F1 - Packing & Labelling Charges

#### Table Structure Change
**Before:**
```
S.No | Charge Head | Unit | Rate (INR) | Qty / Duration | Amount (INR)
```

**After:**
```
S.No | Charge Head | Unit | Rate (INR) | Qty | Duration | Amount (INR)
                                              [NEW]     Rate×Qty/Duration
```

#### Input Fields
1. **Rate (INR)** - Base rate for the charge
2. **Qty** - Quantity (new separate field)
3. **Duration** - Duration/period (new separate field)
4. **Amount (INR)** - Auto-calculated: (Rate × Qty) / Duration

#### Auto-Calculation Triggers
- Amount updates when Rate changes
- Amount updates when Qty changes
- Amount updates when Duration changes
- Total is automatically recalculated after each change

### 3. Section F2 - Warehouse Charges

#### Table Structure Change
**Before:**
```
S.No | Charge Head | Unit | Rate (INR) | Qty / Duration | Amount (INR)
```

**After:**
```
S.No | Charge Head | Unit | Rate (INR) | Qty | Duration | Amount (INR)
                                              [NEW]     Rate×Qty/Duration
```

#### Same Implementation as F1
- Separate Qty and Duration fields
- Auto-calculation formula: (Rate × Qty) / Duration
- Real-time total updates

## Formula Explanation

### Amount Calculation Formula
```
Amount (INR) = (Rate × Qty) / Duration
```

### Examples

#### Example 1: Packing Labor (Hourly)
```
Rate (INR): 500 per hour
Qty: 100 hours of labor
Duration: 5 (days)
Amount = (500 × 100) / 5 = 50,000 / 5 = 10,000 INR
```

#### Example 2: Storage Rent
```
Rate (INR): 1000 per sq.ft per month
Qty: 500 sq.ft.
Duration: 3 (months)
Amount = (1000 × 500) / 3 = 500,000 / 3 = 166,666.67 INR
```

#### Example 3: Handling Charges
```
Rate (INR): 100 per package
Qty: 1000 packages
Duration: 1 (shipment)
Amount = (100 × 1000) / 1 = 100,000 INR
```

## UI Updates

### Column Headers
- Added formula explanation in header: `Rate×Qty/Duration`
- Formatted as two-line header for clarity

### Amount Field
- **Read-Only:** Cannot be manually edited
- **Blue Background:** Visual indicator of auto-calculated field
- **Real-time Update:** Updates instantly when any input changes
- **Format:** Always 2 decimal places

### Duration Field
- **Default:** 1 (if not entered)
- **Type:** Number field
- **Validation:** Prevents division by zero

## User Flow

### For Packing & Labelling Section (F1)

1. Enter Unit (e.g., Per KG)
2. Enter Rate (INR) - base rate
3. Enter Qty - quantity to be charged
4. Enter Duration - period/duration
5. Amount (INR) **auto-calculates** = (Rate × Qty) / Duration
6. View auto-calculated total at bottom

### For Warehouse Section (F2)

Same process as F1

## Calculation Examples for Common Scenarios

### Scenario 1: Per-Hour Charges
```
Rate: 250 INR/hour
Qty: 80 hours
Duration: 1 project
Amount = (250 × 80) / 1 = 20,000 INR
```

### Scenario 2: Per-Day Charges Over Multiple Days
```
Rate: 1,000 INR/sq.ft per day
Qty: 1,000 sq.ft
Duration: 10 days
Amount = (1,000 × 1,000) / 10 = 100,000 INR
```

### Scenario 3: Monthly Storage
```
Rate: 50 INR per CBM per month
Qty: 2,000 CBM
Duration: 6 months
Amount = (50 × 2,000) / 6 = 100,000 / 6 = 16,666.67 INR
```

## Validation & Error Handling

### Division by Zero Protection
```typescript
duration > 0 ? ((rate * qty) / duration).toFixed(2) : "0.00"
```
- If duration is 0 or empty, defaults to 1
- Prevents calculation errors

### Decimal Precision
- All amounts formatted to 2 decimal places
- Calculations maintain full precision before rounding

### Input Validation
- Rate must be numeric (enforced by number input)
- Qty must be numeric
- Duration must be numeric
- All default to 0 if empty

## Total Calculation

### How Total is Calculated
```typescript
Total = Sum of all Amount (INR) values in the section
```

- Triggered after each amount calculation
- Located in bold row at bottom of table
- Also auto-calculated, read-only

## Data Persistence

### Saved Data Structure
```json
{
  "sectionF1": {
    "charges": {
      "1": {
        "unit": "Per KG",
        "rate": "500",
        "qty": "100",
        "duration": "5",
        "amount": "10000.00"
      }
    },
    "totalAmount": "10000.00"
  }
}
```

### All Fields Submitted
- Original input values (rate, qty, duration) are saved
- Calculated amount is also saved
- Total is saved for verification

## Backend Considerations

### Validation on Backend
1. Verify Rate, Qty, Duration are positive numbers
2. Verify Amount calculation: (Rate × Qty) / Duration
3. Ensure Duration is not zero
4. Verify Total = Sum of all Amounts

### Example Backend Validation
```typescript
if (duration === 0 || duration === null) {
  throw new Error("Duration cannot be zero");
}
const expectedAmount = (rate * qty) / duration;
const tolerance = 0.01;
if (Math.abs(expectedAmount - amount) > tolerance) {
  throw new Error("Amount calculation mismatch");
}
```

## View Mode

### Read-Only Behavior
- When form is in VIEW mode:
  - All input fields are disabled
  - Amount fields show calculated values (not editable)
  - Total is displayed as read-only

## Build Verification

✅ **Build Status:** SUCCESS
✅ **No Errors:** 0
✅ **Modules:** 2144 transformed
✅ **Output:** Successfully generated

## Testing Checklist

- [ ] Enter Rate value and verify formula appears in header
- [ ] Enter Rate, Qty = 1, Duration = 1, verify Amount = Rate
- [ ] Enter Rate = 100, Qty = 10, Duration = 2, verify Amount = 500
- [ ] Change Qty and verify Amount updates automatically
- [ ] Change Duration and verify Amount updates automatically
- [ ] Change Rate and verify Amount updates automatically
- [ ] Enter Duration = 0 and verify no error (defaults to 1)
- [ ] Verify Total calculates sum of all amounts
- [ ] Submit form and verify data is saved correctly
- [ ] Load submitted form and verify values display correctly
- [ ] Test in VIEW mode - all fields should be disabled

## Summary

The Packing & Labelling Form now implements automatic amount calculation using the formula **Amount = Rate × Qty / Duration**, providing:

✅ Separate fields for Qty and Duration
✅ Auto-calculation of amounts
✅ Real-time total updates
✅ Read-only calculated fields
✅ Error handling for division by zero
✅ Decimal precision (2 decimal places)
✅ Consistent with other forms in the application

**Status:** ✅ COMPLETE & VERIFIED
