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
        // 1. Try fetching from local backend microservice (yfinance + 1hr cache)
        console.log(`[Currency] Fetching rate for ${fromCurrency}/${toCurrency} from backend...`);
        const response = await fetch(
            `/api/currency/exchange-rate?from=${fromCurrency.toUpperCase()}&to=${toCurrency.toUpperCase()}`
        );

        if (response.ok) {
            const data = await response.json();
            if (data.status === 'success' && data.rate) {
                console.log(`[Currency] Backend rate: ${fromCurrency}/${toCurrency} = ${data.rate}`);
                exchangeRateCache[cacheKey] = {
                    rate: data.rate,
                    timestamp: Date.now(),
                };
                return data.rate;
            }
        }
        
        console.warn(`[Currency] Backend service failed, falling back to public ExchangeRate-API`);
    } catch (backendError) {
        console.warn(`[Currency] Backend connection error:`, backendError);
    }

    try {
        // 2. Fallback to public exchangerate-api.com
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
        console.error("Currency conversion fallback error:", error);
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
