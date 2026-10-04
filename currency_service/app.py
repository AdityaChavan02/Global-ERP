"""
Currency Conversion Microservice - Frankfurter (ECB data)
-------------------------------------------------------
Uses the Frankfurter open API (https://www.frankfurter.app) which publishes
European Central Bank reference rates under the ECB's free-to-use data policy.
No API key required. No ToS conflict. MIT-compatible for commercial use.

Behaviour is identical to the previous yfinance implementation so no callers
need to change:
  - GET  /health
  - GET  /api/supported-currencies
  - GET  /api/exchange-rate?from_currency=USD&to_currency=INR
  - POST /api/exchange-rate  {from_currency, to_currency}
  - POST /api/convert        {amount, from_currency, to_currency}
  - GET  /api/cache-status
  - POST /api/clear-cache

Rates are fetched from Frankfurter, cached in-memory for CACHE_DURATION
seconds (default 1 h), and served from cache on subsequent calls.
INR is supported via the ECB's EUR/INR cross-rate path (Frankfurter includes
INR natively as of 2024).
"""

import os
import logging
import threading
from datetime import datetime, timedelta
from typing import Dict, Optional, Tuple

import requests
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

FLASK_ENV = os.getenv("FLASK_ENV", "development")
CACHE_DURATION = int(os.getenv("CACHE_DURATION", 3600))  # 1 hour default
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:3000"
).split(",")
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")

CORS(app, origins=ALLOWED_ORIGINS, methods=["GET", "POST", "OPTIONS"])

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

# ── Frankfurter base URL ───────────────────────────────────────────────────────
FRANKFURTER_BASE = "https://api.frankfurter.app"

# Currencies that Frankfurter/ECB publishes (confirmed list including INR).
# USD is the base we always query against so every pair is reachable.
SUPPORTED_CURRENCIES = sorted([
    "AED", "AUD", "CAD", "CHF", "CNY", "EUR", "GBP",
    "HKD", "INR", "JPY", "SGD", "USD",
])

# ── In-memory rate cache ───────────────────────────────────────────────────────
_cache_lock = threading.Lock()
_rate_cache: Dict[str, Dict] = {}


def _cache_valid(entry: Dict) -> bool:
    return (datetime.now() - entry["timestamp"]) < timedelta(seconds=CACHE_DURATION)


def _fetch_rate_from_frankfurter(
    from_currency: str, to_currency: str
) -> Tuple[Optional[float], Optional[str]]:
    """
    Fetch a single cross-rate from Frankfurter.

    Strategy: ask for `from_currency -> to_currency` directly.
    Frankfurter always returns rates relative to the `from` currency.
    """
    if from_currency == to_currency:
        return 1.0, None

    try:
        url = f"{FRANKFURTER_BASE}/latest"
        params = {"from": from_currency, "to": to_currency}
        resp = requests.get(url, params=params, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        rate = data["rates"].get(to_currency)
        if rate is None:
            return None, f"Rate not found for {from_currency}/{to_currency}"
        logger.info("Frankfurter: %s/%s = %s", from_currency, to_currency, rate)
        return float(rate), None
    except requests.RequestException as exc:
        msg = f"Frankfurter request failed: {exc}"
        logger.error(msg)
        return None, msg
    except (KeyError, ValueError) as exc:
        msg = f"Unexpected Frankfurter response: {exc}"
        logger.error(msg)
        return None, msg


def get_exchange_rate(
    from_currency: str, to_currency: str = "INR"
) -> Tuple[Optional[float], Optional[str]]:
    """Return (rate, error) with in-memory caching."""
    key = f"{from_currency}_{to_currency}"
    with _cache_lock:
        if key in _rate_cache and _cache_valid(_rate_cache[key]):
            logger.debug("Cache hit: %s", key)
            return _rate_cache[key]["rate"], None

    rate, error = _fetch_rate_from_frankfurter(from_currency, to_currency)
    if rate is not None:
        with _cache_lock:
            _rate_cache[key] = {"rate": rate, "timestamp": datetime.now()}
    return rate, error


# ── API routes ─────────────────────────────────────────────────────────────────

@app.route("/health", methods=["GET"])
def health_check():
    return jsonify(
        {"status": "healthy", "timestamp": datetime.now().isoformat(),
         "service": "currency-conversion-service"}
    ), 200


@app.route("/api/supported-currencies", methods=["GET"])
def get_supported_currencies():
    return jsonify(
        {"status": "success", "currencies": SUPPORTED_CURRENCIES,
         "count": len(SUPPORTED_CURRENCIES)}
    ), 200


@app.route("/api/exchange-rate", methods=["GET", "POST"])
def api_exchange_rate():
    try:
        if request.method == "POST":
            body = request.get_json() or {}
            from_currency = body.get("from_currency", "").upper()
            to_currency = body.get("to_currency", "INR").upper()
        else:
            from_currency = request.args.get("from_currency", "").upper()
            to_currency = request.args.get("to_currency", "INR").upper()

        if not from_currency:
            return jsonify({"status": "error", "error": "from_currency is required"}), 400
        if from_currency not in SUPPORTED_CURRENCIES:
            return jsonify({"status": "error",
                            "error": f"{from_currency} not supported"}), 400
        if to_currency not in SUPPORTED_CURRENCIES:
            return jsonify({"status": "error",
                            "error": f"{to_currency} not supported"}), 400

        rate, error = get_exchange_rate(from_currency, to_currency)
        if error or rate is None:
            return jsonify({"status": "error", "from_currency": from_currency,
                            "to_currency": to_currency, "error": error,
                            "timestamp": datetime.now().isoformat()}), 500

        return jsonify({"status": "success", "rate": rate,
                        "from_currency": from_currency, "to_currency": to_currency,
                        "timestamp": datetime.now().isoformat()}), 200
    except Exception as exc:
        logger.error("exchange-rate error: %s", exc)
        return jsonify({"status": "error", "error": str(exc)}), 500


@app.route("/api/convert", methods=["POST"])
def api_convert():
    try:
        body = request.get_json() or {}
        amount_raw = body.get("amount")
        from_currency = body.get("from_currency", "").upper()
        to_currency = body.get("to_currency", "INR").upper()

        if not amount_raw:
            return jsonify({"status": "error", "error": "amount is required"}), 400
        if not from_currency:
            return jsonify({"status": "error", "error": "from_currency is required"}), 400

        try:
            amount = float(amount_raw)
        except ValueError:
            return jsonify({"status": "error", "error": f"Invalid amount: {amount_raw}"}), 400

        if amount <= 0:
            return jsonify({"status": "error", "error": "amount must be > 0"}), 400

        if from_currency not in SUPPORTED_CURRENCIES:
            return jsonify({"status": "error",
                            "error": f"{from_currency} not supported"}), 400
        if to_currency not in SUPPORTED_CURRENCIES:
            return jsonify({"status": "error",
                            "error": f"{to_currency} not supported"}), 400

        rate, error = get_exchange_rate(from_currency, to_currency)
        if error or rate is None:
            return jsonify({"status": "error", "original_amount": amount,
                            "from_currency": from_currency, "to_currency": to_currency,
                            "error": error,
                            "timestamp": datetime.now().isoformat()}), 500

        converted = round(amount * rate, 2)
        return jsonify({"status": "success", "original_amount": amount,
                        "converted_amount": converted, "from_currency": from_currency,
                        "to_currency": to_currency, "rate": rate,
                        "timestamp": datetime.now().isoformat()}), 200
    except Exception as exc:
        logger.error("convert error: %s", exc)
        return jsonify({"status": "error", "error": str(exc)}), 500


@app.route("/api/cache-status", methods=["GET"])
def cache_status():
    with _cache_lock:
        info = {
            "total_cached_pairs": len(_rate_cache),
            "cached_pairs": [
                {"pair": k, "rate": v["rate"],
                 "age_seconds": (datetime.now() - v["timestamp"]).total_seconds(),
                 "valid": _cache_valid(v)}
                for k, v in _rate_cache.items()
            ],
        }
    return jsonify(info), 200


@app.route("/api/clear-cache", methods=["POST"])
def clear_cache():
    with _cache_lock:
        _rate_cache.clear()
    return jsonify({"status": "success", "message": "Cache cleared"}), 200


@app.errorhandler(404)
def not_found(_):
    return jsonify({"status": "error", "error": "Endpoint not found"}), 404


@app.errorhandler(500)
def internal_error(exc):
    logger.error("Internal server error: %s", exc)
    return jsonify({"status": "error", "error": "Internal server error"}), 500


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5001))
    host = os.getenv("HOST", "0.0.0.0")
    debug = FLASK_ENV == "development"
    logger.info("Starting Currency Conversion Service on %s:%s", host, port)
    logger.info("Data source: Frankfurter (ECB reference rates) — no API key needed")
    logger.info("Supported currencies: %s", ", ".join(SUPPORTED_CURRENCIES))
    app.run(host=host, port=port, debug=debug)
