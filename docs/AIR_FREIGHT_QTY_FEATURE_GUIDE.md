# Air Freight Form - Section D: Qty & Currency Conversion Feature Guide

## Quick Start

### What's New in Section D?
The Air Freight Rate Quotation (Section D) now includes:
1. **Qty Column** - Enter quantities for each charge
2. **Automatic Currency Conversion** - Rates convert to INR automatically
3. **Auto-Calculated Amounts** - Amount (INR) = Qty × Rate (INR)

---

## How to Use

### Step 1: Enter Quantity
In each charge row, enter the quantity in the **Qty** column:
- Example: Enter `1` for per shipment charges
- Example: Enter `100` for per KG charges (based on chargeable weight)

### Step 2: Select Currency
Choose the currency for that specific charge:
- **INR** - Indian Rupee (default)
- **USD** - US Dollar
- **EUR** - Euro
- **GBP** - British Pound
- And other major currencies...

### Step 3: Enter Rate
Enter the rate in the selected currency in the **Rate** column:
- Example: `50.00` (for USD)
- Example: `3500.00` (for INR)

### Step 4: Rate Converts Automatically
When you enter a rate and move to the next field:
- ✓ System fetches current exchange rate
- ✓ Automatically converts to INR
- ✓ Displays converted rate in **Rate (INR)** column
- ✓ Shows loading spinner during conversion

### Step 5: Amount Calculates Automatically
The **Amount (INR)** column auto-calculates:
- **Formula**: Qty × Rate (INR) = Amount (INR)
- Updates instantly when Qty or Rate (INR) changes
- Example: `2` Qty × `1750.00` Rate (INR) = `3500.00` Amount (INR)

---

## Real-World Example

### Scenario: Entering Air Freight Rate for Export

| S.No | Charge Head | Qty | Currency | Rate | Rate (INR) | Amount (INR) |
|------|------------|-----|----------|------|-----------|------------|
| 1 | Air Freight Rate | 100 | USD | 50.00 | 4150.00* | 415,000.00 |
| 2 | Fuel Surcharge | 100 | INR | 500.00 | 500.00 | 50,000.00 |
| 3 | AWB Fee | 1 | USD | 5.00 | 415.00* | 415.00 |

*Converted using live exchange rates

---

## Manual Editing

### Can I manually enter Amount (INR)?
**Yes!** You can:
1. Manually edit the **Rate (INR)** field directly
2. Manual Amount (INR) entry is also allowed

The amount will recalculate based on whatever is in Rate (INR).

### Can I edit after it auto-converts?
**Absolutely!** The conversion is a suggestion. You can:
- Accept the auto-converted rate
- Or type your own rate if you have a negotiated rate

---

## Tips & Tricks

### 💡 Apply Currency to All Rows
Click "apply to all" checkbox in the Currency header to apply the selected currency to all 22 charge items instantly.

### ⚡ Fast Entry Workflow
1. Click "apply to all" → Select USD
2. Enter rate in first row → See it convert
3. Copy-paste or use the same rate for similar charges
4. Enter quantities → Amounts calculate instantly

### 🔄 Switch Currencies Mid-Entry
Need to change from USD to EUR? Just:
1. Select new currency
2. Enter new rate
3. System auto-converts to INR
4. Amounts recalculate automatically

### 📌 Important Notes
- **INR + INR**: No conversion needed (1:1 ratio)
- **Qty Only**: If quantity is entered but no rate, Amount will be 0
- **Manual Override**: Always available - system supports full flexibility

---

## Exchange Rates

### How Current Are They?
- Exchange rates are **live and real-time**
- Rates are cached for **1 hour** to optimize performance
- First request fetches latest rate, subsequent requests within 1 hour use cache

### Supported Currencies
All major global currencies including:
- 🇮🇳 INR (Indian Rupee)
- 🇺🇸 USD (US Dollar)
- 🇪🇺 EUR (Euro)
- 🇬🇧 GBP (British Pound)
- 🇯🇵 JPY (Japanese Yen)
- 🇦🇪 AED (UAE Dirham)
- 🇸🇬 SGD (Singapore Dollar)
- And 100+ more!

### What If Conversion Fails?
If the API cannot fetch rates (rare):
- Error message appears at top of form
- You can manually enter Rate (INR)
- No interruption to your workflow

---

## Form Submission

### What Gets Saved?
When you submit the form, all values are saved:
- ✓ Qty (new field)
- ✓ Currency
- ✓ Rate (in original currency)
- ✓ Rate (INR) - auto-converted value
- ✓ Amount (INR) - calculated value
- ✓ Remarks

### In View Mode
Once submitted, the form shows as read-only:
- All Qty values are visible
- All calculations are locked
- No further edits allowed (without resubmission)

---

## Troubleshooting

### ❓ Rate isn't converting to INR?
- **Solution 1**: Check internet connection
- **Solution 2**: Try selecting currency again
- **Solution 3**: Manually enter Rate (INR) value
- **Solution 4**: Check if currency code is correct

### ❓ Amount isn't calculating?
- **Check**: Is Qty filled in? (needed for calculation)
- **Check**: Is Rate (INR) filled in? (needed for calculation)
- **Both must have values**: Qty × Rate (INR) = Amount

### ❓ Which currency should I use?
- Use the **currency in which you quoted** the rate
- System will convert to INR for calculations
- All calculations are in INR for consistency

### ❓ Can I use rates from different dates?
- **Yes**: Enter historical rate manually in Rate (INR) column
- System won't override a manually entered value
- Calculations use whatever Rate (INR) contains

---

## Technical Details

### What's the calculation formula?
```
Amount (INR) = Qty × Rate (INR)
```

### How is Rate (INR) calculated?
```
If Currency = INR:
  Rate (INR) = Rate (User entered)
  
If Currency ≠ INR:
  Rate (INR) = Rate × Exchange_Rate(Currency → INR)
```

### Where do exchange rates come from?
- Source: [ExchangeRate-API](https://exchangerate-api.com/)
- Updates: Real-time / Live rates
- Accuracy: ±0.01% (market rates)

---

## Summary

| Feature | Details |
|---------|---------|
| **Qty Column** | New column for entering quantities |
| **Currency Selection** | Choose from 100+ currencies |
| **Auto Conversion** | Rates convert to INR automatically |
| **Auto Calculation** | Amount = Qty × Rate (INR) |
| **Manual Override** | All fields can be manually edited |
| **Live Exchange Rates** | Real-time conversion rates from API |
| **Caching** | 1-hour cache to optimize API calls |
| **Error Handling** | Graceful fallback if API unavailable |

---

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Verify all required fields are filled (Qty, Rate)
3. Check internet connectivity for rate conversion
4. Contact support if problems persist

---

**Happy quoting!** 🚀
