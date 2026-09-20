"""
Currency Conversion Microservice using yfinance
Production-ready Flask API for real-time currency conversion
"""

import os
import logging
from datetime import datetime, timedelta
from typing import Dict, Tuple, Optional
import yfinance as yf
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import threading
from functools import lru_cache

# Load environment variables
load_dotenv()

# Initialize Flask app
app = Flask(__name__)

# Configuration
FLASK_ENV = os.getenv('FLASK_ENV', 'development')
CACHE_DURATION = int(os.getenv('CACHE_DURATION', 3600))  # 1 hour default
ALLOWED_ORIGINS = os.getenv('ALLOWED_ORIGINS', 'http://localhost:5173,http://localhost:3000').split(',')
LOG_LEVEL = os.getenv('LOG_LEVEL', 'INFO')

# Configure CORS
CORS(app, origins=ALLOWED_ORIGINS, methods=['GET', 'POST', 'OPTIONS'])

# Configure logging
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL),
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# In-memory cache with thread safety
cache_lock = threading.Lock()
exchange_rate_cache: Dict[str, Dict] = {}

# Supported currency pairs for forex (ticker format in yfinance)
FOREX_TICKERS = {
    'USD': 'USDINR=X',
    'EUR': 'EURINR=X',
    'GBP': 'GBPINR=X',
    'JPY': 'JPYINR=X',
    'AED': 'AEDINR=X',
    'SGD': 'SGDINR=X',
    'HKD': 'HKDINR=X',
    'CNY': 'CNYINR=X',
    'AUD': 'AUDINR=X',
    'CAD': 'CADINR=X',
    'CHF': 'CHFINR=X',
}

SUPPORTED_CURRENCIES = list(FOREX_TICKERS.keys()) + ['INR']
SUPPORTED_CURRENCIES.sort()


def is_cache_valid(cache_entry: Dict) -> bool:
    """Check if cached rate is still valid"""
    if 'timestamp' not in cache_entry:
        return False
    
    cache_age = datetime.now() - cache_entry['timestamp']
    return cache_age < timedelta(seconds=CACHE_DURATION)


def get_exchange_rate_from_yfinance(from_currency: str, to_currency: str = 'INR') -> Tuple[Optional[float], Optional[str]]:
    """
    Fetch exchange rate from yfinance
    
    Args:
        from_currency: Source currency code (e.g., 'USD')
        to_currency: Target currency code (default: 'INR')
    
    Returns:
        Tuple of (rate, error_message)
        - If successful: (rate_value, None)
        - If error: (None, error_message)
    """
    try:
        # If converting to same currency, return 1
        if from_currency.upper() == to_currency.upper():
            return 1.0, None
        
        # INR to other currency - need to invert
        if from_currency.upper() == 'INR':
            ticker_symbol = f'INR{to_currency.upper()}=X'
        else:
            # Other currency to INR
            if from_currency.upper() not in FOREX_TICKERS:
                return None, f"Currency {from_currency} not supported"
            ticker_symbol = FOREX_TICKERS[from_currency.upper()]
        
        logger.info(f"Fetching rate for {ticker_symbol}")
        
        # Fetch data from yfinance
        ticker = yf.Ticker(ticker_symbol)
        data = ticker.history(period='1d')
        
        if data.empty:
            return None, f"No data available for {from_currency}/{to_currency}"
        
        # Get the closing price (most reliable)
        rate = float(data['Close'].iloc[-1])
        
        logger.info(f"Successfully fetched rate: {from_currency}/{to_currency} = {rate}")
        return rate, None
        
    except Exception as e:
        error_msg = f"Error fetching exchange rate: {str(e)}"
        logger.error(error_msg)
        return None, error_msg


def get_exchange_rate(from_currency: str, to_currency: str = 'INR') -> Tuple[Optional[float], Optional[str]]:
    """
    Get exchange rate with caching
    
    Args:
        from_currency: Source currency code
        to_currency: Target currency code (default: 'INR')
    
    Returns:
        Tuple of (rate, error_message)
    """
    cache_key = f"{from_currency.upper()}_{to_currency.upper()}"
    
    # Check cache
    with cache_lock:
        if cache_key in exchange_rate_cache:
            cache_entry = exchange_rate_cache[cache_key]
            if is_cache_valid(cache_entry):
                logger.info(f"Cache hit for {cache_key}")
                return cache_entry['rate'], None
    
    # Fetch from yfinance
    rate, error = get_exchange_rate_from_yfinance(from_currency, to_currency)
    
    # Update cache if successful
    if rate is not None:
        with cache_lock:
            exchange_rate_cache[cache_key] = {
                'rate': rate,
                'timestamp': datetime.now()
            }
    
    return rate, error


def convert_currency(amount: float, from_currency: str, to_currency: str = 'INR') -> Tuple[Optional[float], Optional[str]]:
    """
    Convert amount from one currency to another
    
    Args:
        amount: Amount to convert
        from_currency: Source currency code
        to_currency: Target currency code (default: 'INR')
    
    Returns:
        Tuple of (converted_amount, error_message)
    """
    if amount <= 0:
        return None, "Amount must be greater than 0"
    
    rate, error = get_exchange_rate(from_currency, to_currency)
    
    if error or rate is None:
        return None, error
    
    try:
        converted = round(amount * rate, 2)
        return converted, None
    except Exception as e:
        return None, f"Conversion error: {str(e)}"


# ─── API Routes ──────────────────────────────────────────────────────

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'service': 'currency-conversion-service'
    }), 200


@app.route('/api/supported-currencies', methods=['GET'])
def get_supported_currencies():
    """Get list of supported currencies"""
    return jsonify({
        'status': 'success',
        'currencies': SUPPORTED_CURRENCIES,
        'count': len(SUPPORTED_CURRENCIES)
    }), 200


@app.route('/api/exchange-rate', methods=['GET', 'POST'])
def api_exchange_rate():
    """
    Get exchange rate between two currencies
    
    Query/Body params:
        - from_currency (required): Source currency code
        - to_currency (optional): Target currency code (default: INR)
    
    Returns:
        {
            'status': 'success' or 'error',
            'rate': float,
            'from_currency': str,
            'to_currency': str,
            'timestamp': ISO timestamp,
            'error': str (if error)
        }
    """
    try:
        # Get parameters
        if request.method == 'POST':
            data = request.get_json() or {}
            from_currency = data.get('from_currency', '').upper()
            to_currency = data.get('to_currency', 'INR').upper()
        else:
            from_currency = request.args.get('from_currency', '').upper()
            to_currency = request.args.get('to_currency', 'INR').upper()
        
        # Validate input
        if not from_currency:
            return jsonify({
                'status': 'error',
                'error': 'from_currency parameter is required'
            }), 400
        
        if from_currency not in SUPPORTED_CURRENCIES:
            return jsonify({
                'status': 'error',
                'error': f"Currency {from_currency} not supported. Supported: {', '.join(SUPPORTED_CURRENCIES)}"
            }), 400
        
        if to_currency not in SUPPORTED_CURRENCIES:
            return jsonify({
                'status': 'error',
                'error': f"Currency {to_currency} not supported. Supported: {', '.join(SUPPORTED_CURRENCIES)}"
            }), 400
        
        # Get rate
        rate, error = get_exchange_rate(from_currency, to_currency)
        
        if error or rate is None:
            return jsonify({
                'status': 'error',
                'from_currency': from_currency,
                'to_currency': to_currency,
                'error': error,
                'timestamp': datetime.now().isoformat()
            }), 500
        
        return jsonify({
            'status': 'success',
            'rate': rate,
            'from_currency': from_currency,
            'to_currency': to_currency,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"Error in exchange-rate endpoint: {str(e)}")
        return jsonify({
            'status': 'error',
            'error': str(e)
        }), 500


@app.route('/api/convert', methods=['POST'])
def api_convert():
    """
    Convert currency amount
    
    Body params:
        - amount (required): Amount to convert (float)
        - from_currency (required): Source currency code
        - to_currency (optional): Target currency code (default: INR)
    
    Returns:
        {
            'status': 'success' or 'error',
            'original_amount': float,
            'converted_amount': float,
            'from_currency': str,
            'to_currency': str,
            'rate': float,
            'timestamp': ISO timestamp,
            'error': str (if error)
        }
    """
    try:
        data = request.get_json() or {}
        
        # Get parameters
        amount_str = data.get('amount')
        from_currency = data.get('from_currency', '').upper()
        to_currency = data.get('to_currency', 'INR').upper()
        
        # Validate input
        if not amount_str:
            return jsonify({
                'status': 'error',
                'error': 'amount parameter is required'
            }), 400
        
        if not from_currency:
            return jsonify({
                'status': 'error',
                'error': 'from_currency parameter is required'
            }), 400
        
        # Parse amount
        try:
            amount = float(amount_str)
        except ValueError:
            return jsonify({
                'status': 'error',
                'error': f"Invalid amount: {amount_str}"
            }), 400
        
        # Validate currencies
        if from_currency not in SUPPORTED_CURRENCIES:
            return jsonify({
                'status': 'error',
                'error': f"Currency {from_currency} not supported. Supported: {', '.join(SUPPORTED_CURRENCIES)}"
            }), 400
        
        if to_currency not in SUPPORTED_CURRENCIES:
            return jsonify({
                'status': 'error',
                'error': f"Currency {to_currency} not supported. Supported: {', '.join(SUPPORTED_CURRENCIES)}"
            }), 400
        
        # Convert
        converted, error = convert_currency(amount, from_currency, to_currency)
        
        if error or converted is None:
            return jsonify({
                'status': 'error',
                'original_amount': amount,
                'from_currency': from_currency,
                'to_currency': to_currency,
                'error': error,
                'timestamp': datetime.now().isoformat()
            }), 500
        
        # Get rate for response
        rate, _ = get_exchange_rate(from_currency, to_currency)
        
        return jsonify({
            'status': 'success',
            'original_amount': amount,
            'converted_amount': converted,
            'from_currency': from_currency,
            'to_currency': to_currency,
            'rate': rate,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"Error in convert endpoint: {str(e)}")
        return jsonify({
            'status': 'error',
            'error': str(e)
        }), 500


@app.route('/api/cache-status', methods=['GET'])
def cache_status():
    """Get cache status for debugging"""
    with cache_lock:
        cache_info = {
            'total_cached_pairs': len(exchange_rate_cache),
            'cached_pairs': [
                {
                    'pair': key,
                    'rate': entry['rate'],
                    'age_seconds': (datetime.now() - entry['timestamp']).total_seconds(),
                    'valid': is_cache_valid(entry)
                }
                for key, entry in exchange_rate_cache.items()
            ]
        }
    
    return jsonify(cache_info), 200


@app.route('/api/clear-cache', methods=['POST'])
def clear_cache():
    """Clear the cache (admin endpoint)"""
    with cache_lock:
        exchange_rate_cache.clear()
    
    return jsonify({
        'status': 'success',
        'message': 'Cache cleared'
    }), 200


# Error handlers
@app.errorhandler(404)
def not_found(error):
    return jsonify({
        'status': 'error',
        'error': 'Endpoint not found'
    }), 404


@app.errorhandler(500)
def internal_error(error):
    logger.error(f"Internal server error: {str(error)}")
    return jsonify({
        'status': 'error',
        'error': 'Internal server error'
    }), 500


if __name__ == '__main__':
    port = int(os.getenv('PORT', 5001))
    host = os.getenv('HOST', '0.0.0.0')
    debug = FLASK_ENV == 'development'
    
    logger.info(f"Starting Currency Conversion Service on {host}:{port}")
    logger.info(f"Environment: {FLASK_ENV}")
    logger.info(f"Supported currencies: {', '.join(SUPPORTED_CURRENCIES)}")
    
    app.run(host=host, port=port, debug=debug)
