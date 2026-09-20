# Air Freight Inquiry Form - Section D Updates

## Overview
Added enhanced calculation features to Section D (Air Freight Rate Quotation) of the Air Freight Inquiry Form with automatic currency conversion and amount calculations.

## Changes Made

### 1. **New Qty Column**
- Added a new "Qty" column in the Section D rate table
- Users can now enter quantities for each charge line item
- Positioned between "Basis" and "Currency" columns for logical flow

### 2. **Automatic Amount Calculation**
- **Formula**: Amount (INR) = Qty × Rate (INR)
- The "Amount(INR)" column now auto-calculates based on:
  - Quantity entered in the Qty column
  - Rate (INR) value in the Rate (INR) column
- Updates automatically when either Qty or Rate (INR) changes
- Amount field can still be manually edited if needed

### 3. **Currency Conversion System**
- **New Utility Module**: `src/app/utils/currencyConversion.ts`
  - Implements automatic currency conversion from any currency to INR
  - Uses [ExchangeRate-API](https://exchangerate-api.com/) for real-time exchange rates
  - Includes intelligent rate caching (1-hour cache duration to minimize API calls)
  
### 4. **Smart Currency Handling**
- When user selects a currency (e.g., USD) and enters a rate:
  - The system automatically converts the rate to INR using current exchange rates
  - Displays the converted rate in the "Rate (INR)" column
  - Shows a loading spinner during conversion
  - Conversion happens on blur (when user leaves the Rate field)

- **Special Handling**:
  - If INR is selected, Rate and Rate (INR) are the same (1:1 ratio)
  - If user manually enters a Rate (INR), that value takes precedence
  - Empty rates are handled gracefully with no conversion errors

### 5. **User Experience Features**
- **Visual Feedback**: Loading spinner appears during currency conversion
- **Error Handling**: Graceful error messages if API fails
- **Real-time Calculation**: All calculations update instantly
- **Manual Override**: Users can manually edit Amount (INR) if needed
- **Apply All Currency**: Existing "apply to all" checkbox applies selected currency to all charge items

## Technical Implementation

### New Files Created
```
Frontend/src/app/utils/currencyConversion.ts
```

### Modified Files
```
Frontend/src/app/components/AirFreightInquiryForm.tsx
- Added import for currencyConversion utility
- Added state management for conversion rates and converting status
- Added handleCurrencyAndRateChange() function for currency conversion
- Added calculateAmount() function for auto-calculation
- Updated table structure with new Qty column
- Enhanced row rendering with conversion logic and loading states
```

## Data Fields Added to Form State

Each charge item now includes:
- `sectionD.charges.{id}.qty` - Quantity
- (Existing `sectionD.charges.{id}.currency` - Currency selection)
- (Existing `sectionD.charges.{id}.rateUsd` - Rate in selected currency)
- (Existing `sectionD.charges.{id}.rateInr` - Rate in INR [now auto-populated])
- (Existing `sectionD.charges.{id}.amount` - Amount in INR [now auto-calculated])

## API Integration

### External API Used
- **ExchangeRate-API** (`https://api.exchangerate-api.com/v4/latest/`)
- Free tier available (no API key required for basic usage)
- Real-time exchange rate data
- No authentication needed

### Supported Currencies
All major currencies are supported including:
- INR, USD, EUR, GBP, JPY, AED, SGD, HKD, CNY, AUD, CAD, CHF, etc.

## Browser Compatibility
- Uses native Fetch API for HTTP requests
- CORS enabled on public API
- No special browser plugins required

## Performance Optimizations
1. **Rate Caching**: Exchange rates cached for 1 hour to reduce API calls
2. **Lazy Loading**: Conversion only happens when rate or currency changes
3. **Debounced Updates**: Calculations optimized with setTimeout for better performance

## User Workflow

### For Entering Charges in Section D:
1. Enter Quantity in the "Qty" column
2. Select Currency (e.g., USD, EUR, GBP)
3. Enter Rate in the "Rate" column (in the selected currency)
4. System automatically:
   - Fetches current exchange rate
   - Converts Rate to INR and displays in "Rate (INR)"
   - Calculates Amount (INR) = Qty × Rate (INR)
5. All calculations appear in "Amount(INR)" column
6. Optional: Add remarks in "Remarks" column

### Manual Override
- If user wants to manually set Rate (INR), they can edit that field directly
- Amount (INR) will recalculate based on the manual Rate (INR) value

## Error Handling
- **Failed Conversion**: If API fails, user gets error message: "Failed to fetch currency conversion rate. Please check your rate manually."
- **Invalid Currency**: Returns 0 and prompts user to check manually
- **Network Issues**: Gracefully degraded with cache fallback

## Testing Recommendations
1. Test with different currencies (USD, EUR, GBP, AED, etc.)
2. Verify amount calculations with various quantities
3. Test currency change while rate is being entered
4. Verify cache is working by changing same currency twice (second request should be instant)
5. Test manual editing of fields
6. Verify form submission with new Qty field

## Notes
- The `rateUsd` field name is retained for backward compatibility (it now accepts any currency)
- The system is designed to work in both EDIT and VIEW modes
- In VIEW mode, all fields including Qty are read-only
- Conversion rates are cached client-side, no database changes required
