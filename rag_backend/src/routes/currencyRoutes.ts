/**
 * Currency Conversion Routes
 */

import express, { Router } from 'express';
import {
    getExchangeRate,
    convertCurrency,
    getSupportedCurrencies,
    batchConvert,
    getCacheStatus,
    clearCache,
} from '../controllers/currencyController';

const router: Router = express.Router();

/**
 * Public routes
 */

// Get exchange rate
router.get('/exchange-rate', getExchangeRate);

// Convert currency
router.post('/convert', convertCurrency);

// Get supported currencies
router.get('/supported', getSupportedCurrencies);

// Batch convert
router.post('/batch-convert', batchConvert);

/**
 * Admin routes (should be protected by middleware in production)
 */

// Get cache status
router.get('/cache-status', getCacheStatus);

// Clear cache
router.post('/clear-cache', clearCache);

export default router;
