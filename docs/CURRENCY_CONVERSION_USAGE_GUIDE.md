# Currency Conversion & Qty Calculation - Usage Guide

## Overview
Both Air Freight and Ocean Freight inquiry forms now support automatic currency conversion and quantity-based amount calculations.

## Air Freight Form - Section D (Rate Quotation)

### Table Columns

```
S.No. | Charge Head | Basis | Qty | Currency | Rate | Rate (INR) | Amount(INR) | Remarks
```

### How to Use

#### Step 1: Select Currency
1. Click on the **Currency** dropdown
2. Select the currency (USD, EUR, GBP, INR, etc.)

#### Step 2: Enter Rate
1. Enter the rate value in the **Rate** field
2. The system automatically converts it to INR and displays in **Rate (INR)**
3. If converting, you'll see a spinner in the Rate (INR) field

**Examples:**
- Rate: 100 USD → Rate (INR): ~8300 INR (approx)
- Rate: 50 EUR → Rate (INR): ~4500 INR (approx)
- Rate: 5000 INR → Rate (INR): 5000 INR (no conversion)

#### Step 3: Enter Quantity
1. Enter the **Qty** value (e.g., 1, 2.5, 10)

#### Step 4: Auto-Calculate Amount
1. The **Amount(INR)** field automatically calculates: **Qty × Rate (INR)**
2. No manual entry needed - it's read-only
3. Updates in real-time as you change Qty or Rate (INR)

**Example:**
```
Qty: 2
Rate (INR): 8300
Amount(INR): 16,600 (2 × 8300)
```

#### Step 5: Add Remarks (Optional)
1. Add any remarks or notes about this charge

---

## Ocean Freight Form - Section D (Rate Quotation)

### Table Columns

```
S.No. | Charge Head | Currency | Rate | Rate (INR) | Qty | Amount (INR) | Container Type | Per Unit | Validity | Remarks
```

### How to Use

The process is identical to Air Freight form:

#### Step 1: Select Currency
- Choose currency from dropdown

#### Step 2: Enter Rate
- Enter rate value
- System automatically converts to INR
- Shows spinner during conversion

#### Step 3: Enter Qty
- Enter quantity needed

#### Step 4: Amount Auto-Calculates
- Amount (INR) = Qty × Rate (INR)
- Read-only, auto-calculated field

#### Step 5: Select Container Type & Per Unit
- Choose container type (20ft, 40ft, etc.)
- Select charging basis (Per Container, Per B/L, Per MT, etc.)

#### Step 6: Set Validity
- Enter the rate validity date

#### Step 7: Add Remarks
- Add any additional notes

---

## Currency Conversion Details

### Supported Currencies

| Code | Currency | Symbol |
|------|----------|--------|
| INR | Indian Rupee | ₹ |
| USD | US Dollar | $ |
| EUR | Euro | € |
| GBP | British Pound | £ |
| JPY | Japanese Yen | ¥ |
| AED | UAE Dirham | د.إ |
| SGD | Singapore Dollar | S$ |
| HKD | Hong Kong Dollar | HK$ |
| CNY | Chinese Yuan | ¥ |
| AUD | Australian Dollar | A$ |
| CAD | Canadian Dollar | C$ |
| CHF | Swiss Franc | CHF |

### How Conversion Works

1. **Real-time API Call**: When you enter a rate in non-INR currency, the system calls exchangerate-api.com
2. **Instant Update**: The Rate (INR) field updates automatically
3. **Spinner Indicator**: Shows loading state while converting
4. **Caching**: Exchange rates are cached for 1 hour to reduce API calls
5. **Error Handling**: If conversion fails, an error message is displayed

### Example Conversions (Approximate)

```
Currency Entry → Converted to INR
100 USD → 8,300 INR
50 EUR → 4,500 INR
1,000 GBP → 1,04,000 INR
10,000 JPY → 6,700 INR
100 AED → 2,300 INR
```

---

## Features Explained

### 1. Automatic Rate Conversion

**Scenario:** You need to enter a freight rate of $100 USD

```
1. Select Currency: USD
2. Enter Rate: 100
3. Wait for conversion (spinner shows)
4. Rate (INR) automatically filled: ~8,300
5. Ready to use for calculations
```

### 2. Quantity-Based Amount Calculation

**Scenario:** 500 KG of cargo at converted rate

```
Rate (INR): 8,300
Qty: 500
Amount(INR): 4,150,000 (auto-calculated)
```

### 3. Multiple Charge Lines

Each charge line works independently:
- Different currencies per charge
- Automatic conversion for each
- Amount calculated for each charge
- Total at the bottom sums all amounts

### 4. Manual Override (If Needed)

If you disagree with the conversion:
1. The Rate (INR) field is manually editable
2. You can override the automatic conversion
3. Amount (INR) will recalculate based on your entered value

---

## Error Handling

### Conversion Failed
**Message:** "Failed to fetch currency conversion rate. Please check your rate manually."

**What to do:**
1. Check your internet connection
2. The Rate (INR) field remains editable
3. You can manually enter the converted rate
4. Or try again by re-entering the original rate

### API Issues
**Message:** "Error converting currency. Please try again."

**What to do:**
1. Wait a few seconds
2. Try entering the rate again
3. If persistent, use cached rates or manual entry

---

## Tips & Best Practices

### 1. Always Enter INR Amounts for Accuracy
- If you know the INR rate, select INR and enter directly
- Avoids dependency on real-time conversion API

### 2. Verify Conversions
- Check converted rates against your records
- Use manual override if rates seem incorrect

### 3. Batch Entries with Same Currency
**Tip:** Use the **"apply to all"** checkbox in the Currency header
- Click checkbox to apply first row's currency to all rows
- Saves time when all charges are in same currency

### 4. Review Before Submission
- Always review Amount (INR) calculations before submitting
- Verify Qty and Rate (INR) values are correct

### 5. Export/Save Data
- After form submission, rates and conversions are saved
- You can view submitted data in VIEW mode

---

## Calculation Flow Diagram

```
┌─────────────────────────────────────┐
│ User Selects Currency (e.g., USD)   │
└────────────────┬────────────────────┘
                 │
                 ▼
        ┌─────────────────┐
        │ User Enters Rate │
        │   (e.g., 100)   │
        └────────┬────────┘
                 │
                 ▼
    ┌────────────────────────────┐
    │ System Converts to INR     │
    │ (100 USD → 8,300 INR)      │
    │ [Shows Spinner]            │
    └────────┬───────────────────┘
             │
             ▼
    ┌──────────────────────┐
    │ Rate (INR) Updated   │
    │ (Ready to use)       │
    └────────┬─────────────┘
             │
             ▼
    ┌──────────────────────┐
    │ User Enters Qty      │
    │ (e.g., 500 KG)       │
    └────────┬─────────────┘
             │
             ▼
    ┌────────────────────────────────┐
    │ Auto-Calculate Amount (INR)    │
    │ Qty × Rate (INR)               │
    │ 500 × 8,300 = 4,150,000 INR    │
    └────────────────────────────────┘
```

---

## Form Submission

When you submit the form, all data is saved including:
- Original Rate (in selected currency)
- Converted Rate (INR)
- Quantity
- Calculated Amount (INR)
- Remarks and other details

**Note:** Backend can validate conversion accuracy if needed.

---

## Frequently Asked Questions

### Q: What if I don't know the exchange rate?
**A:** The system automatically fetches current rates from exchangerate-api.com. Just enter the rate in your currency.

### Q: Can I enter rates without conversion?
**A:** Yes, select INR as currency and enter the INR rate directly.

### Q: Are exchange rates real-time?
**A:** Yes, but they're cached for 1 hour to optimize performance.

### Q: Can I edit Rate (INR) after conversion?
**A:** Yes, it's manually editable if you want to override the automatic conversion.

### Q: How are amounts calculated?
**A:** Amount (INR) = Qty × Rate (INR), always in INR for consistency.

### Q: What if API is down?
**A:** You can still enter amounts manually or wait for API to be available again.

---

## Support

For issues or questions:
1. Check that internet connection is active
2. Verify currency code is valid
3. Check Rate (INR) field for correct conversion
4. Review Amount (INR) calculation: Qty × Rate (INR)
5. Contact support if conversion API issues persist
