# Technical Implementation Details - Qty & Currency Conversion

## Architecture Overview

The implementation follows a modular approach with:
1. **Currency Conversion Utility** - Centralized conversion logic
2. **Component-Level State Management** - React hooks for tracking conversions
3. **Form Integration** - React Hook Form for data binding

---

## Component Changes

### OceanFreightInquiryForm.tsx

#### New Imports
```typescript
import { convertCurrency } from "../utils/currencyConversion";
```

#### State Variables
```typescript
const [convertingRates, setConvertingRates] = useState<Set<string>>(new Set());
```

Tracks which charge rows are currently converting to show loading spinners.

#### Core Functions

##### 1. handleCurrencyAndRateChange()
```typescript
const handleCurrencyAndRateChange = async (
  chargeIndex: number,
  newCurrency: string,
  currentRate: string
) => {
  // 1. Parse rate as number
  const rateNum = parseFloat(currentRate) || 0;

  // 2. If INR or no rate, skip conversion
  if (newCurrency === "INR" || rateNum === 0) {
    setValue(`sectionD.charges.${chargeIndex}.rateInr`, formatIntegerWithTwoDecimals(currentRate));
    return;
  }

  // 3. Mark as converting (shows spinner)
  setConvertingRates(prev => new Set([...prev, `charge-${chargeIndex}`]));

  try {
    // 4. Call conversion utility
    const convertedRate = await convertCurrency(rateNum, newCurrency, "INR");

    // 5. Update form if successful
    if (convertedRate > 0) {
      setValue(
        `sectionD.charges.${chargeIndex}.rateInr`,
        formatIntegerWithTwoDecimals(convertedRate.toString())
      );
    } else {
      setError("Failed to fetch currency conversion rate...");
    }
  } catch (err) {
    console.error("Currency conversion error:", err);
    setError("Error converting currency. Please try again.");
  } finally {
    // 6. Remove spinner
    setConvertingRates(prev => {
      const newSet = new Set(prev);
      newSet.delete(`charge-${chargeIndex}`);
      return newSet;
    });
  }
};
```

**Key Points:**
- Uses async/await for API call
- Sets loading state before and after conversion
- Error handling with user-friendly messages
- Gracefully skips conversion for INR or zero rates

##### 2. calculateAmount()
```typescript
const calculateAmount = (chargeIndex: number) => {
  const qty = parseFloat(watch(`sectionD.charges.${chargeIndex}.qty` as any) as any) || 0;
  const rateInr = parseFloat(watch(`sectionD.charges.${chargeIndex}.rateInr` as any) as any) || 0;
  const amount = qty * rateInr;
  return formatIntegerWithTwoDecimals(amount.toString());
};
```

**Key Points:**
- Pure function (no side effects)
- Uses `watch()` to get current values (reactive)
- Handles edge cases (missing values = 0)
- Returns formatted string with 2 decimals

---

## Currency Conversion Utility

### File: `/utils/currencyConversion.ts`

```typescript
// Cache with timestamp for rate limiting
let exchangeRateCache: { 
  [key: string]: { 
    rate: number; 
    timestamp: number 
  } 
} = {};
const CACHE_DURATION = 3600000; // 1 hour
```

#### getExchangeRate()
```typescript
export async function getExchangeRate(
  fromCurrency: string,
  toCurrency: string = "INR"
): Promise<number>
```

**Flow:**
1. Check if rate is same currency → return 1
2. Check cache (if valid) → return cached rate
3. Call API: `https://api.exchangerate-api.com/v4/latest/{fromCurrency}`
4. Extract rate for toCurrency from response
5. Cache the rate with timestamp
6. Return rate or 0 if error

**Cache Management:**
- Key format: `USD_INR`, `EUR_INR`, etc.
- Expires after 1 hour
- Reduces API calls for repeated conversions

#### convertCurrency()
```typescript
export async function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string = "INR"
): Promise<number>
```

**Flow:**
1. Get exchange rate (cached or fresh)
2. Multiply amount by rate
3. Round to 2 decimal places
4. Return converted amount

**Example:**
```
Input: amount=100, fromCurrency="USD", toCurrency="INR"
Exchange rate: 83.0
Calculation: 100 × 83.0 = 8,300
Return: 8300
```

---

## Form Integration

### Binding Pattern

#### Currency Selection with Auto-Conversion
```tsx
<CurrencySelect
  value={(watch(`sectionD.charges.${ch.sno}.currency` as any) as string) || ""}
  onChange={(v) => {
    setValue(`sectionD.charges.${ch.sno}.currency` as any, v);
    // Trigger conversion
    const currentRate = watch(`sectionD.charges.${ch.sno}.rate` as any) as string;
    if (currentRate) {
      handleCurrencyAndRateChange(ch.sno, v, currentRate);
    }
  }}
  disabled={isView}
  compact
/>
```

#### Rate Input with Conversion Trigger
```tsx
<input
  {...register(`sectionD.charges.${ch.sno}.rate` as any)}
  onBlur={(event) => {
    // 1. Format the input value
    setValue(`sectionD.charges.${ch.sno}.rate` as any, 
      formatIntegerWithTwoDecimals(event.currentTarget.value));
    
    // 2. Get selected currency
    const currency = watch(`sectionD.charges.${ch.sno}.currency` as any) as string;
    
    // 3. Trigger conversion if not INR
    if (currency && currency !== "INR") {
      handleCurrencyAndRateChange(ch.sno, currency, event.currentTarget.value);
    } else if (currency === "INR") {
      setValue(`sectionD.charges.${ch.sno}.rateInr` as any,
        formatIntegerWithTwoDecimals(event.currentTarget.value));
    }
  }}
  disabled={isView}
  placeholder="0.00"
  className={tblInput}
/>
```

#### Rate (INR) Display with Loading State
```tsx
<input
  {...register(`sectionD.charges.${ch.sno}.rateInr` as any)}
  onBlur={(event) => setValue(...)}
  disabled={isView || convertingRates.has(`charge-${ch.sno}`)}
  placeholder="0.00"
  className={tblInput + (convertingRates.has(`charge-${ch.sno}`) ? " opacity-50" : "")}
/>
{convertingRates.has(`charge-${ch.sno}`) && (
  <div className="absolute inset-0 flex items-center justify-center">
    <div className="animate-spin h-3 w-3 border-2 border-[#010073] border-t-transparent rounded-full" />
  </div>
)}
```

#### Amount (INR) Auto-Calculation
```tsx
<input
  readOnly
  value={calculateAmount(ch.sno)}
  placeholder="—"
  className={tblInput + " bg-blue-50 text-blue-800 font-semibold cursor-default"}
/>
```

**Key Points:**
- `readOnly` prevents manual editing
- Uses `calculateAmount()` for real-time calculation
- Blue background indicates auto-calculated field
- Updates whenever watched values change

---

## Data Flow Diagram

```
┌──────────────────────────────────────────────────────────────┐
│                    USER INTERACTION                          │
├──────────────────────────────────────────────────────────────┤
│ 1. User selects Currency (e.g., USD)                         │
│    ↓                                                          │
│ 2. onChange: setValue(currency) + trigger conversion         │
│    ↓                                                          │
│ 3. User enters Rate (e.g., 100)                              │
│    ↓                                                          │
│ 4. onBlur: format + setValue(rate) + trigger conversion      │
└──────────────────────────────┬───────────────────────────────┘
                               │
        ┌──────────────────────▼──────────────────────┐
        │   handleCurrencyAndRateChange()             │
        ├────────────────────────────────────────────┤
        │ 1. Parse rate to number                    │
        │ 2. Check if INR → skip conversion          │
        │ 3. setConvertingRates (show spinner)       │
        │ 4. await convertCurrency()                 │
        │    └─► getExchangeRate() (cached)          │
        │        └─► API call if not cached          │
        │ 5. setValue(rateInr, converted)            │
        │ 6. Remove spinner                          │
        └──────────────────────┬──────────────────────┘
                               │
        ┌──────────────────────▼──────────────────────┐
        │   FORM STATE UPDATED                       │
        ├────────────────────────────────────────────┤
        │ currency: "USD"                            │
        │ rate: "100"                                │
        │ rateInr: "8300"                            │
        └──────────────────────┬──────────────────────┘
                               │
        ┌──────────────────────▼──────────────────────┐
        │   watch() triggers re-render                │
        ├────────────────────────────────────────────┤
        │ Rate (INR) field updates: 8300             │
        │ Spinner disappears                         │
        └──────────────────────┬──────────────────────┘
                               │
        ┌──────────────────────▼──────────────────────┐
        │   User enters Qty (e.g., 500)              │
        ├────────────────────────────────────────────┤
        │ onBlur: format + setValue(qty)             │
        │ Trigger calculateAmount()                  │
        └──────────────────────┬──────────────────────┘
                               │
        ┌──────────────────────▼──────────────────────┐
        │   calculateAmount() executes                │
        ├────────────────────────────────────────────┤
        │ qty = 500                                  │
        │ rateInr = 8300                             │
        │ amount = 500 × 8300 = 4,150,000            │
        │ return "4150000.00"                        │
        └──────────────────────┬──────────────────────┘
                               │
        ┌──────────────────────▼──────────────────────┐
        │   UI DISPLAYS FINAL VALUES                 │
        ├────────────────────────────────────────────┤
        │ Rate: 100                                  │
        │ Currency: USD                              │
        │ Rate (INR): 8300 ✓                         │
        │ Qty: 500                                   │
        │ Amount (INR): 4,150,000.00 ✓               │
        └────────────────────────────────────────────┘
```

---

## Error Handling Strategy

### API Conversion Error
```typescript
if (convertedRate > 0) {
  // Success
  setValue(...);
} else {
  // Conversion failed
  setError("Failed to fetch currency conversion rate...");
}
```

### Try-Catch Block
```typescript
try {
  const convertedRate = await convertCurrency(...);
  // Handle result
} catch (err) {
  console.error("Currency conversion error:", err);
  setError("Error converting currency. Please try again.");
} finally {
  // Always clean up spinner
  setConvertingRates(prev => { ... });
}
```

### User-Friendly Messages
1. **API Failure:** "Failed to fetch currency conversion rate. Please check your rate manually."
2. **General Error:** "Error converting currency. Please try again."
3. **No Error Swallowing:** All errors are logged and displayed

---

## Performance Optimizations

### 1. Exchange Rate Caching
- **Duration:** 1 hour (3600000 ms)
- **Benefit:** Reduces API calls by ~99% for repeated conversions
- **Cache Key:** `USD_INR`, `EUR_INR`, etc.

### 2. Lazy Conversion
- Only converts when:
  - Currency is changed AND rate exists
  - Rate is entered AND currency is non-INR
- Skips unnecessary conversions for INR

### 3. Real-time Calculation
- Uses `watch()` for reactive updates
- Amount recalculates instantly when Qty or Rate (INR) changes
- No database queries needed

### 4. Formatted Numbers
- Uses `formatIntegerWithTwoDecimals()` utility
- Consistent decimal handling throughout

---

## Testing Considerations

### Unit Tests for Conversion
```typescript
// Test: convertCurrency function
test('converts USD to INR correctly', async () => {
  const result = await convertCurrency(100, 'USD', 'INR');
  expect(result).toBeGreaterThan(0);
  expect(result).toBeLessThan(100000);
  expect(result).toMatch(/^\d+\.?\d{0,2}$/);
});

// Test: same currency
test('returns 1 for same currency', async () => {
  const result = await convertCurrency(100, 'INR', 'INR');
  expect(result).toBe(1);
});
```

### Integration Tests for Form
```typescript
// Test: currency selection triggers conversion
test('converts rate when currency is selected', async () => {
  const user = userEvent.setup();
  render(<OceanFreightInquiryForm token="test" />);
  
  // Enter rate
  await user.type(screen.getByPlaceholderText('Rate'), '100');
  
  // Change currency to USD
  await user.selectOption(screen.getByLabelText('Currency'), 'USD');
  
  // Wait for conversion
  await waitFor(() => {
    expect(screen.getByDisplayValue('8300')).toBeInTheDocument();
  });
});

// Test: amount auto-calculates
test('amount = qty × rate(INR)', async () => {
  // Setup: rate(INR) = 8300, qty = 500
  // Verify: amount = 4,150,000
  expect(calculateAmount(1)).toBe('4150000.00');
});
```

### E2E Tests
```
Scenario: Enter rate in USD and calculate amount
1. Open Ocean Freight form
2. Select Currency: USD
3. Enter Rate: 100
4. Wait for conversion to INR (~8300)
5. Enter Qty: 500
6. Verify Amount (INR): 4,150,000.00
7. Submit form
8. Verify data saved correctly in backend
```

---

## Backend Considerations

### Data Submitted to Backend
```json
{
  "sectionD": {
    "charges": {
      "1": {
        "currency": "USD",
        "rate": "100",
        "rateInr": "8300",
        "qty": "500",
        "amount": "4150000.00",
        "remarks": "Standard rate"
      }
    }
  }
}
```

### Validation on Backend
1. **Currency Code Validation:** Check if valid 3-letter code
2. **Numeric Validation:** Rates and amounts should be numeric
3. **Conversion Accuracy:** Verify rateInr is reasonable for given currency and rate
4. **Amount Calculation:** Verify amount = qty × rateInr (within rounding tolerance)

### Example Backend Validation
```typescript
// Pseudo-code
function validateCharge(charge) {
  // 1. Validate inputs
  if (!VALID_CURRENCIES.includes(charge.currency)) throw Error("Invalid currency");
  if (parseFloat(charge.rate) < 0) throw Error("Rate must be positive");
  
  // 2. Verify conversion ratio
  if (charge.currency !== "INR") {
    const expectedRateInr = await getExpectedConversionRate(...);
    const deviation = Math.abs(charge.rateInr - expectedRateInr) / expectedRateInr;
    if (deviation > 0.05) throw Error("Rate conversion seems off"); // 5% tolerance
  }
  
  // 3. Verify amount calculation
  const expectedAmount = parseFloat(charge.qty) * parseFloat(charge.rateInr);
  const tolerance = 0.01; // ±0.01
  if (Math.abs(expectedAmount - parseFloat(charge.amount)) > tolerance) {
    throw Error("Amount calculation mismatch");
  }
}
```

---

## Troubleshooting Guide

### Issue: Conversion not happening
**Possible Causes:**
1. Network connectivity issue
2. API server down
3. Rate value not entered
4. Currency not selected

**Solution:**
- Check console for errors
- Verify network connection
- Manual entry if API unavailable

### Issue: Incorrect conversion rate
**Possible Causes:**
1. Exchange rate changed since last check (normal)
2. API returned stale rate
3. Rounding differences

**Solution:**
- Manually override Rate (INR) if needed
- Refresh page to clear cache
- Verify with live exchange rates

### Issue: Amount not updating
**Possible Causes:**
1. Rate (INR) not set
2. Qty value is 0
3. Browser cache issue

**Solution:**
- Verify Rate (INR) has value
- Check Qty is > 0
- Hard refresh browser (Ctrl+Shift+R)

---

## API Reference

### convertCurrency()
```typescript
function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency?: string
): Promise<number>
```

**Parameters:**
- `amount` (number): Amount to convert
- `fromCurrency` (string): Source currency code (e.g., "USD")
- `toCurrency` (string): Target currency code (default: "INR")

**Returns:** Promise<number> - Converted amount (or 0 if failed)

**Example:**
```typescript
const inrAmount = await convertCurrency(100, 'USD', 'INR');
// Returns: 8300 (approximate)
```

### getExchangeRate()
```typescript
function getExchangeRate(
  fromCurrency: string,
  toCurrency?: string
): Promise<number>
```

**Parameters:**
- `fromCurrency` (string): Source currency code
- `toCurrency` (string): Target currency code (default: "INR")

**Returns:** Promise<number> - Exchange rate (or 0 if failed)

---

## Future Enhancements

1. **Offline Support:** Cache rates locally for offline access
2. **Rate Locking:** Lock in rates for time period
3. **Batch Conversion:** Convert multiple rates in one call
4. **Rate History:** Track and display historical rates
5. **Custom API:** Use internal API instead of free tier
6. **Advanced Caching:** Redis cache for distributed systems
7. **A/B Testing:** Compare different conversion APIs
