/**
 * Currency Conversion Utilities
 * Uses exchange rates to convert currencies to INR
 */

// Cache for exchange rates with timestamp
let exchangeRateCache: { [key: string]: { rate: number; timestamp: number } } = {};
const CACHE_DURATION = 3600000; // 1 hour in milliseconds

/**
 * Fetch exchange rate from API or cache
 * Uses exchangerate-api.com for free exchange rates
 */
export async function getExchangeRate(fromCurrency: string, toCurrency: string = "INR"): Promise<number> {
    // If converting to same currency, return 1
    if (fromCurrency.toUpperCase() === toCurrency.toUpperCase()) {
        return 1;
    }

    const cacheKey = `${fromCurrency.toUpperCase()}_${toCurrency.toUpperCase()}`;

    // Check if rate is cached and still valid
    if (exchangeRateCache[cacheKey]) {
        const { rate, timestamp } = exchangeRateCache[cacheKey];
        if (Date.now() - timestamp < CACHE_DURATION) {
            return rate;
        }
    }

    try {
        // Using exchangerate-api.com (no API key needed for basic usage)
        // For production, consider using a paid API or backend endpoint
        const response = await fetch(
            `https://api.exchangerate-api.com/v4/latest/${fromCurrency.toUpperCase()}`
        );

        if (!response.ok) {
            throw new Error(`Exchange rate API error: ${response.statusText}`);
        }

        const data = await response.json();
        const rate = data.rates[toCurrency.toUpperCase()];

        if (!rate) {
            throw new Error(`Currency ${toCurrency} not found in exchange rates`);
        }

        // Cache the rate
        exchangeRateCache[cacheKey] = {
            rate,
            timestamp: Date.now(),
        };

        return rate;
    } catch (error) {
        console.error("Currency conversion error:", error);
        // Return a fallback rate (should be handled by UI)
        return 0;
    }
}

/**
 * Convert amount from one currency to another
 */
export async function convertCurrency(
    amount: number,
    fromCurrency: string,
    toCurrency: string = "INR"
): Promise<number> {
    try {
        const rate = await getExchangeRate(fromCurrency, toCurrency);
        if (rate === 0) return 0;
        return Math.round(amount * rate * 100) / 100; // Round to 2 decimal places
    } catch (error) {
        console.error("Currency conversion error:", error);
        return 0;
    }
}

/**
 * Get common currency codes
 */
export const COMMON_CURRENCIES = [
    { code: "INR", label: "Indian Rupee (₹)" },
    { code: "USD", label: "US Dollar ($)" },
    { code: "EUR", label: "Euro (€)" },
    { code: "GBP", label: "British Pound (£)" },
    { code: "JPY", label: "Japanese Yen (¥)" },
    { code: "AED", label: "UAE Dirham (د.إ)" },
    { code: "SGD", label: "Singapore Dollar (S$)" },
    { code: "HKD", label: "Hong Kong Dollar (HK$)" },
    { code: "CNY", label: "Chinese Yuan (¥)" },
    { code: "AUD", label: "Australian Dollar (A$)" },
    { code: "CAD", label: "Canadian Dollar (C$)" },
    { code: "CHF", label: "Swiss Franc (CHF)" },
];
