# Currency Service — Now using Frankfurter (ECB)

## What changed

`yfinance` was removed in favour of **[Frankfurter](https://www.frankfurter.app/)**.

| | yfinance | Frankfurter (new) |
|---|---|---|
| Licence | Yahoo ToS — personal use only | ECB open data — commercial use ✅ |
| API key | No key but ToS violation for commercial | None required |
| Data source | Yahoo Finance | European Central Bank |
| INR support | Yes (USDINR=X ticker) | Yes (native) |
| Rate freshness | Real-time | ECB business day (updated ~16:00 CET) |
| Compliance flag | ⚠️ COMPLIANCE-REGISTER Decision D-17 | ✅ Cleared |

## Supported currencies

`AED AUD CAD CHF CNY EUR GBP HKD INR JPY SGD USD`

ECB updates rates every business day around 16:00 CET. Rates are cached in-memory for
1 hour (configurable via `CACHE_DURATION` env var) so the service never hammers the API.

## API (unchanged — all callers work without modification)

```
GET  /health
GET  /api/supported-currencies
GET  /api/exchange-rate?from_currency=USD&to_currency=INR
POST /api/exchange-rate   {"from_currency":"USD","to_currency":"INR"}
POST /api/convert         {"amount":1000,"from_currency":"USD","to_currency":"INR"}
GET  /api/cache-status
POST /api/clear-cache
```

## Open-source compliance note

Frankfurter is itself open source (MIT) and the underlying ECB data is published under
ECB's free-to-use terms with no restrictions on commercial embedding.
This satisfies COMPLIANCE-REGISTER Decision D-17 (replace yfinance before any commercial deployment).
