# yFinance Currency Conversion - Integration Guide

## Overview

Your project has been upgraded from using `exchangerate-api.com` (browser-based) to a production-grade Python microservice using **yfinance** for currency conversion.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ FRONTEND (React)                                            │
│ - AirFreightInquiryForm.tsx                                 │
│ - ExportDashboard.tsx                                       │
│ - currencyConversion.ts (updated)                           │
└────────┬────────────────────────────────────────────────────┘
         │ HTTP Request
         ↓
┌─────────────────────────────────────────────────────────────┐
│ NODE.JS BACKEND (Express)                                   │
│ - /api/currency/* routes (NEW)                              │
│ - currencyService.ts (wrapper)                              │
│ - currencyController.ts (request handler)                   │
└────────┬────────────────────────────────────────────────────┘
         │ HTTP Request
         ↓
┌─────────────────────────────────────────────────────────────┐
│ PYTHON CURRENCY SERVICE (Flask)                             │
│ - currency_service/app.py                                   │
│ - yfinance library                                          │
│ - In-memory caching                                         │
└────────┬────────────────────────────────────────────────────┘
         │ Fetch rates
         ↓
┌─────────────────────────────────────────────────────────────┐
│ YAHOO FINANCE (Data Source)                                 │
│ - Real-time forex data                                      │
│ - 100% Free, no API key needed                              │
└─────────────────────────────────────────────────────────────┘
```

## Setup Instructions

### Step 1: Set Up Python Currency Service

#### Option A: Local Development

```bash
# Navigate to currency service directory
cd currency_service

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On Mac/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Create .env file
cp .env.example .env

# Start the service
python app.py
```

Service will run on `http://localhost:5001`

#### Option B: Docker

```bash
# Build image
docker build -t currency-service:latest .

# Run container
docker run -p 5001:5001 currency-service:latest

# Or with docker-compose
docker-compose up -d
```

### Step 2: Configure Node.js Backend

The backend is already configured. Just ensure:

1. **Environment variable is set in `rag_backend/.env`:**
   ```
   CURRENCY_SERVICE_URL="http://localhost:5001"
   ```

2. **Routes are imported in `rag_backend/src/app.ts`:**
   ```typescript
   import currencyRoutes from "./routes/currencyRoutes";
   app.use("/api/currency", currencyRoutes);
   ```

### Step 3: Start All Services

```bash
# Terminal 1: Python Currency Service
cd currency_service
python app.py
# Output: "Starting Currency Conversion Service on 0.0.0.0:5001"

# Terminal 2: Node.js Backend
cd rag_backend
npm run dev
# Output: "Server running on port 5000"

# Terminal 3: React Frontend
cd Frontend
npm run dev
# Output: "Local: http://localhost:5173"
```

## Testing

### Test Currency Service (Python)

```bash
# Health check
curl http://localhost:5001/health

# Get exchange rate
curl "http://localhost:5001/api/exchange-rate?from=USD&to=INR"

# Convert amount
curl -X POST http://localhost:5001/api/convert \
  -H "Content-Type: application/json" \
  -d '{"amount": 100, "from_currency": "USD", "to_currency": "INR"}'
```

### Test Node.js Backend Integration

```bash
# Through Node.js backend
curl "http://localhost:5000/api/currency/exchange-rate?from=USD&to=INR"

# Convert through backend
curl -X POST http://localhost:5000/api/currency/convert \
  -H "Content-Type: application/json" \
  -d '{"amount": 100, "from": "USD", "to": "INR"}'
```

### Test in Frontend

1. Open air freight inquiry form
2. Select a currency (USD, EUR, etc.)
3. Enter a rate value
4. You should see automatic conversion to INR
5. Open browser DevTools (F12) → Console
6. You'll see logs like:
   ```
   [Currency] Converting 100 USD to INR via backend
   [Currency] Backend conversion: 100 USD = 8345.00 INR
   ```

## API Endpoints

### Frontend → Node.js Backend Endpoints

**Get Exchange Rate**
```
GET /api/currency/exchange-rate?from=USD&to=INR
```

**Convert Currency**
```
POST /api/currency/convert
Content-Type: application/json

{
  "amount": 100,
  "from": "USD",
  "to": "INR"
}
```

**Get Supported Currencies**
```
GET /api/currency/supported
```

**Batch Convert**
```
POST /api/currency/batch-convert
Content-Type: application/json

{
  "conversions": [
    {"amount": 100, "from_currency": "USD"},
    {"amount": 50, "from_currency": "EUR"}
  ]
}
```

### Node.js Backend → Python Service Endpoints

Direct access (usually through the wrapper service):

```
GET  /api/exchange-rate?from=USD&to=INR
POST /api/convert
GET  /api/supported-currencies
POST /api/batch-convert
GET  /api/cache-status        (admin)
POST /api/clear-cache         (admin)
```

## Configuration

### Python Service Configuration

Edit `currency_service/.env`:

```env
FLASK_ENV=production
PORT=5001
CACHE_DURATION=3600        # 1 hour cache
LOG_LEVEL=INFO
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000,http://localhost:5000
```

### Node.js Backend Configuration

Edit `rag_backend/.env`:

```env
CURRENCY_SERVICE_URL="http://localhost:5001"
```

### Frontend Configuration

Edit `Frontend/.env` (if needed):

```env
REACT_APP_BACKEND_URL=http://localhost:5000
```

## File Structure

```
project/
├── currency_service/          (NEW - Python service)
│   ├── app.py                 (Main Flask app with yfinance)
│   ├── requirements.txt        (Python dependencies)
│   ├── Dockerfile             (Docker build config)
│   ├── docker-compose.yml     (Docker run config)
│   ├── .env.example           (Environment template)
│   └── README.md              (Service documentation)
│
├── rag_backend/               (Node.js backend - UPDATED)
│   ├── src/
│   │   ├── controllers/
│   │   │   └── currencyController.ts    (NEW - Request handler)
│   │   ├── routes/
│   │   │   └── currencyRoutes.ts        (NEW - API routes)
│   │   ├── services/
│   │   │   └── currencyService.ts       (NEW - Service wrapper)
│   │   ├── utils/
│   │   │   └── logger.ts                (NEW - Logging utility)
│   │   └── app.ts                       (UPDATED - Added currency routes)
│   └── .env                            (UPDATED - Added CURRENCY_SERVICE_URL)
│
└── Frontend/                  (React frontend - UPDATED)
    ├── src/app/
    │   ├── components/
    │   │   ├── AirFreightInquiryForm.tsx (Uses new service)
    │   │   └── ExportDashboard.tsx       (Uses new service)
    │   └── utils/
    │       └── currencyConversion.ts     (UPDATED - Uses backend service)
```

## Fallback Mechanism

If the Python service is unavailable, the system automatically falls back:

```
User Request
    ↓
Try Python Service → Fails
    ↓
Fallback to exchangerate-api.com (public API)
    ↓
If that also fails → Show error to user
```

This ensures the app keeps working even if the Python service is down for maintenance.

## Advantages Over Previous Implementation

| Aspect | Before (exchangerate-api) | After (yfinance) |
|--------|---------------------------|------------------|
| **Cost** | Free (1,500 req/month limit) | Free (unlimited) |
| **Reliability** | Public API, subject to rate limits | Yahoo Finance infrastructure |
| **Data Quality** | Good | Excellent (financial grade) |
| **Architecture** | Browser → API | Browser → Backend → Service → Yahoo |
| **Caching** | Frontend only | Backend + Frontend |
| **Monitoring** | Limited | Full control via backend |
| **Scalability** | Limited by rate limits | Scalable with multiple service instances |
| **Production-Ready** | Moderate | High |

## Troubleshooting

### Currency Service Not Starting

```bash
# Check Python version
python --version

# Install dependencies
pip install -r requirements.txt

# Run with debug logging
set FLASK_ENV=development
set LOG_LEVEL=DEBUG
python app.py
```

### Conversion Returns 0

1. Check currency service logs: `python app.py` output
2. Test directly: `curl "http://localhost:5001/api/exchange-rate?from=USD&to=INR"`
3. Check internet connection
4. Verify currency code is valid (USD, EUR, etc.)

### Node.js Backend Can't Connect to Python Service

1. Verify Python service is running: `curl http://localhost:5001/health`
2. Check `CURRENCY_SERVICE_URL` in `rag_backend/.env`
3. Check firewall/network settings
4. Docker users: Ensure services are on same network

### High Latency

1. Check cache hit rate: `curl http://localhost:5001/api/cache-status`
2. Increase `CACHE_DURATION` if real-time updates not needed
3. Move service to same machine/network

### CORS Errors

1. Check `ALLOWED_ORIGINS` in `currency_service/.env`
2. Add your frontend URL if missing:
   ```
   ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
   ```

## Production Deployment

### Using Docker Compose (Recommended)

```bash
# In currency_service directory
docker-compose up -d

# Services will be:
# - Python: http://localhost:5001
# - Available internally as: http://currency-service:5001
```

### Using Kubernetes

1. Build Docker image: `docker build -t currency-service:latest .`
2. Push to registry
3. Deploy with K8s manifests (add liveness/readiness probes)

### Using Cloud (AWS, GCP, Azure)

1. Containerize: `docker build -t currency-service .`
2. Deploy to:
   - AWS: ECS/Fargate
   - GCP: Cloud Run
   - Azure: Container Instances

### Environment Setup

```env
FLASK_ENV=production
CACHE_DURATION=3600
LOG_LEVEL=WARNING
ALLOWED_ORIGINS=https://yourdomain.com,https://app.yourdomain.com
```

## Monitoring & Maintenance

### Health Checks

```bash
# Browser
curl http://localhost:5001/health

# Kubernetes (add to deployment)
livenessProbe:
  httpGet:
    path: /health
    port: 5001
  initialDelaySeconds: 10
  periodSeconds: 30
```

### Cache Statistics

```bash
curl http://localhost:5001/api/cache-status
```

### Logs

```bash
# Docker
docker logs currency-service

# File (if configured)
tail -f logs/currency_service.log
```

## Next Steps

1. **Test locally** - Run all three services (Python, Node.js, React)
2. **Verify conversion** - Check air freight form shows correct INR values
3. **Monitor** - Watch console for errors/warnings
4. **Deploy** - Use Docker for consistent deployment
5. **Monitor production** - Watch logs and cache statistics

## Support

For issues:
1. Check service health: `curl http://localhost:5001/health`
2. Review logs
3. Test each layer independently:
   - Frontend → Browser console
   - Node.js → Backend logs
   - Python → Python logs

---

**Version**: 1.0.0  
**Last Updated**: June 2026  
**Status**: Production Ready
