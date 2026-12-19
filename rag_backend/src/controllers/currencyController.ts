/**
 * Currency Conversion Controller
 * Handles API requests for currency conversion
 */

import { Request, Response } from 'express';
import currencyService from '../services/currencyService';
import { createLogger } from '../utils/logger';

const logger = createLogger('CurrencyController');

/**
 * Get exchange rate between two currencies
 * GET /api/currency/exchange-rate?from=USD&to=INR
 */
export async function getExchangeRate(req: Request, res: Response): Promise<void> {
    try {
        const { from, to } = req.query;

        if (!from) {
            res.status(400).json({
                status: 'error',
                error: 'from_currency parameter is required',
            });
            return;
        }

        const fromCurrency = String(from).toUpperCase();
        const toCurrency = String(to || 'INR').toUpperCase();

        const rate = await currencyService.getExchangeRate(fromCurrency, toCurrency);

        if (rate === 0) {
            res.status(500).json({
                status: 'error',
                error: `Failed to get exchange rate for ${fromCurrency}/${toCurrency}`,
            });
            return;
        }

        res.json({
            status: 'success',
            rate,
            from_currency: fromCurrency,
            to_currency: toCurrency,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        logger.error(`Error getting exchange rate: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({
            status: 'error',
            error: 'Something went wrong on our side. Please try again in a moment.',
        });
    }
}

/**
 * Convert amount from one currency to another
 * POST /api/currency/convert
 * Body: { amount: number, from: string, to?: string }
 */
export async function convertCurrency(req: Request, res: Response): Promise<void> {
    try {
        const { amount, from, to } = req.body;

        // Validation
        if (amount === undefined || amount === null) {
            res.status(400).json({
                status: 'error',
                error: 'amount is required',
            });
            return;
        }

        if (!from) {
            res.status(400).json({
                status: 'error',
                error: 'from_currency is required',
            });
            return;
        }

        const numAmount = parseFloat(String(amount));
        if (isNaN(numAmount) || numAmount <= 0) {
            res.status(400).json({
                status: 'error',
                error: 'amount must be a positive number',
            });
            return;
        }

        const fromCurrency = String(from).toUpperCase();
        const toCurrency = String(to || 'INR').toUpperCase();

        const converted = await currencyService.convertCurrency(numAmount, fromCurrency, toCurrency);

        if (converted === 0 && numAmount !== 0) {
            res.status(500).json({
                status: 'error',
                error: `Failed to convert ${fromCurrency} to ${toCurrency}`,
            });
            return;
        }

        res.json({
            status: 'success',
            original_amount: numAmount,
            converted_amount: converted,
            from_currency: fromCurrency,
            to_currency: toCurrency,
            rate: converted / numAmount,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        logger.error(`Error converting currency: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({
            status: 'error',
            error: 'Something went wrong on our side. Please try again in a moment.',
        });
    }
}

/**
 * Get list of supported currencies
 * GET /api/currency/supported
 */
export async function getSupportedCurrencies(req: Request, res: Response): Promise<void> {
    try {
        const currencies = await currencyService.getSupportedCurrencies();

        res.json({
            status: 'success',
            currencies,
            count: currencies.length,
        });
    } catch (error) {
        logger.error(`Error getting supported currencies: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({
            status: 'error',
            error: 'Something went wrong on our side. Please try again in a moment.',
        });
    }
}

/**
 * Batch convert multiple amounts
 * POST /api/currency/batch-convert
 * Body: { conversions: Array<{ amount, from_currency, to_currency? }> }
 */
export async function batchConvert(req: Request, res: Response): Promise<void> {
    try {
        const { conversions } = req.body;

        if (!Array.isArray(conversions)) {
            res.status(400).json({
                status: 'error',
                error: 'conversions must be an array',
            });
            return;
        }

        // Validate each conversion
        for (const conv of conversions) {
            if (conv.amount === undefined || !conv.from_currency) {
                res.status(400).json({
                    status: 'error',
                    error: 'Each conversion needs to have amount and from_currency.',
                });
                return;
            }
        }

        const results = await currencyService.batchConvert(conversions);

        res.json({
            status: 'success',
            results,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        logger.error(`Error in batch conversion: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({
            status: 'error',
            error: 'Something went wrong on our side. Please try again in a moment.',
        });
    }
}

/**
 * Get cache status (admin endpoint)
 * GET /api/currency/cache-status
 */
export async function getCacheStatus(req: Request, res: Response): Promise<void> {
    try {
        const cacheStatus = await currencyService.getCacheStatus();

        res.json({
            status: 'success',
            cache: cacheStatus,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        logger.error(`Error getting cache status: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({
            status: 'error',
            error: 'Something went wrong on our side. Please try again in a moment.',
        });
    }
}

/**
 * Clear cache (admin endpoint)
 * POST /api/currency/clear-cache
 */
export async function clearCache(req: Request, res: Response): Promise<void> {
    try {
        const success = await currencyService.clearCache();

        if (success) {
            res.json({
                status: 'success',
                message: 'Cache cleared successfully',
                timestamp: new Date().toISOString(),
            });
        } else {
            res.status(500).json({
                status: 'error',
                error: 'We couldn\'t clear cache.',
            });
        }
    } catch (error) {
        logger.error(`Error clearing cache: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({
            status: 'error',
            error: 'Something went wrong on our side. Please try again in a moment.',
        });
    }
}
