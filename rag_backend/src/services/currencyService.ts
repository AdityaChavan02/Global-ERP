/**
 * Currency Conversion Service (Node.js wrapper)
 * Communicates with Python yfinance microservice
 * Provides fallback to browser-based conversion if service is unavailable
 */

import axios, { AxiosInstance } from 'axios';
import { createLogger } from '../utils/logger';

const logger = createLogger('CurrencyService');

interface ExchangeRateResponse {
    status: 'success' | 'error';
    rate?: number;
    from_currency?: string;
    to_currency?: string;
    error?: string;
    timestamp?: string;
}

interface ConversionResponse {
    status: 'success' | 'error';
    original_amount?: number;
    converted_amount?: number;
    from_currency?: string;
    to_currency?: string;
    rate?: number;
    error?: string;
    timestamp?: string;
}

class CurrencyConversionService {
    private apiClient: AxiosInstance;
    private serviceUrl: string;
    private maxRetries: number = 3;
    private retryDelay: number = 1000; // ms

    constructor() {
        this.serviceUrl = process.env.CURRENCY_SERVICE_URL || 'http://localhost:5001';

        this.apiClient = axios.create({
            baseURL: this.serviceUrl,
            timeout: 5000,
            headers: {
                'Content-Type': 'application/json',
            },
        });

        // Add retry interceptor
        this.apiClient.interceptors.response.use(
            (response) => response,
            (error) => {
                if (error.response?.status >= 500 || error.code === 'ECONNREFUSED') {
                    logger.warn(`Currency service error: ${error.message}`);
                }
                return Promise.reject(error);
            }
        );

        this.healthCheck();
    }

    /**
     * Health check to verify service is running
     */
    private async healthCheck(): Promise<boolean> {
        try {
            const response = await this.apiClient.get('/health');
            logger.info('Currency service is healthy');
            return response.status === 200;
        } catch (error) {
            logger.warn('Currency service health check didn\'t go through. Service may be unavailable.');
            return false;
        }
    }

    /**
     * Retry logic with exponential backoff
     */
    private async withRetry<T>(
        fn: () => Promise<T>,
        retries: number = this.maxRetries
    ): Promise<T> {
        try {
            return await fn();
        } catch (error) {
            if (retries > 0) {
                await new Promise((resolve) =>
                    setTimeout(resolve, this.retryDelay * (this.maxRetries - retries + 1))
                );
                return this.withRetry(fn, retries - 1);
            }
            throw error;
        }
    }

    /**
     * Get exchange rate between two currencies
     * @param fromCurrency Source currency code (e.g., 'USD')
     * @param toCurrency Target currency code (default: 'INR')
     * @returns Exchange rate or 0 if error
     */
    async getExchangeRate(
        fromCurrency: string,
        toCurrency: string = 'INR'
    ): Promise<number> {
        try {
            if (fromCurrency.toUpperCase() === toCurrency.toUpperCase()) {
                return 1;
            }

            const response = await this.withRetry(() =>
                this.apiClient.get<ExchangeRateResponse>('/api/exchange-rate', {
                    params: {
                        from_currency: fromCurrency.toUpperCase(),
                        to_currency: toCurrency.toUpperCase(),
                    },
                })
            );

            if (response.data.status === 'success' && response.data.rate) {
                logger.debug(
                    `Exchange rate: ${fromCurrency}/${toCurrency} = ${response.data.rate}`
                );
                return response.data.rate;
            }

            logger.error(`Exchange rate error: ${response.data.error}`);
            return 0;
        } catch (error) {
            logger.error(`Failed to get exchange rate: ${error instanceof Error ? error.message : error}`);
            return 0;
        }
    }

    /**
     * Convert amount from one currency to another
     * @param amount Amount to convert
     * @param fromCurrency Source currency code
     * @param toCurrency Target currency code (default: 'INR')
     * @returns Converted amount or 0 if error
     */
    async convertCurrency(
        amount: number,
        fromCurrency: string,
        toCurrency: string = 'INR'
    ): Promise<number> {
        try {
            if (amount <= 0) {
                return 0;
            }

            if (fromCurrency.toUpperCase() === toCurrency.toUpperCase()) {
                return amount;
            }

            const response = await this.withRetry(() =>
                this.apiClient.post<ConversionResponse>('/api/convert', {
                    amount,
                    from_currency: fromCurrency.toUpperCase(),
                    to_currency: toCurrency.toUpperCase(),
                })
            );

            if (response.data.status === 'success' && response.data.converted_amount !== undefined) {
                logger.debug(
                    `Conversion: ${amount} ${fromCurrency} = ${response.data.converted_amount} ${toCurrency}`
                );
                return response.data.converted_amount;
            }

            logger.error(`Conversion error: ${response.data.error}`);
            return 0;
        } catch (error) {
            logger.error(`Failed to convert currency: ${error instanceof Error ? error.message : error}`);
            return 0;
        }
    }

    /**
     * Get list of supported currencies
     */
    async getSupportedCurrencies(): Promise<string[]> {
        try {
            const response = await this.apiClient.get<{
                status: string;
                currencies: string[];
            }>('/api/supported-currencies');

            if (response.data.status === 'success') {
                return response.data.currencies;
            }

            return [];
        } catch (error) {
            logger.error(`Failed to get supported currencies: ${error instanceof Error ? error.message : error}`);
            // Return default list
            return ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AED', 'SGD', 'HKD', 'CNY', 'AUD', 'CAD', 'CHF'];
        }
    }

    /**
     * Batch convert multiple amounts (for optimization)
     */
    async batchConvert(
        conversions: Array<{
            amount: number;
            from_currency: string;
            to_currency?: string;
        }>
    ): Promise<Array<{ success: boolean; converted_amount?: number; error?: string }>> {
        const results = await Promise.all(
            conversions.map(async (conv) => {
                try {
                    const converted = await this.convertCurrency(
                        conv.amount,
                        conv.from_currency,
                        conv.to_currency || 'INR'
                    );
                    return { success: converted > 0, converted_amount: converted };
                } catch (error) {
                    return {
                        success: false,
                        error: error instanceof Error ? error.message : 'Unknown error',
                    };
                }
            })
        );

        return results;
    }

    /**
     * Clear cache (admin operation)
     */
    async clearCache(): Promise<boolean> {
        try {
            const response = await this.apiClient.post<{ status: string; message: string }>(
                '/api/clear-cache'
            );
            logger.info('Cache cleared');
            return response.data.status === 'success';
        } catch (error) {
            logger.error(`Failed to clear cache: ${error instanceof Error ? error.message : error}`);
            return false;
        }
    }

    /**
     * Get cache status (for debugging)
     */
    async getCacheStatus(): Promise<Record<string, any>> {
        try {
            const response = await this.apiClient.get('/api/cache-status');
            return response.data;
        } catch (error) {
            logger.error(`Failed to get cache status: ${error instanceof Error ? error.message : error}`);
            return { error: 'We couldn\'t load cache status just now. Please try again in a moment.' };
        }
    }
}

// Create singleton instance
export const currencyService = new CurrencyConversionService();

export default currencyService;
