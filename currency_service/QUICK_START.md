# Quick Start - Currency Service

Get the Python yfinance currency service running in 5 minutes.

## Prerequisites

- Python 3.11+ (check: `python --version`)
- pip (usually comes with Python)
- Node.js 18+ (for the backend)

## Option 1: Local Development (Recommended for Testing)

### Step 1: Install & Start Python Service

```bash
# Navigate to currency service
cd currency_service

# Create virtual environment
python -m venv venv

# Activate it
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start service
python app.py
```

✅ You should see: `Starting Currency Conversion Service on 0.0.0.0:5001`

### Step 2: Test Python Service (in another terminal)

```bash
# Test health
curl http://localhost:5001/health

# Test conversion
curl "http://localhost:5001/api/exchange-rate?from=USD&to=INR"
```

### Step 3: Start Node.js Backend (in another terminal)

```bash
cd rag_backend

# Make sure .env has this line:
# CURRENCY_SERVICE_URL="http://localhost:5001"

npm run dev
```

✅ You should see: `Server running on port 5000`

### Step 4: Start React Frontend (in another terminal)

```bash
cd Frontend
npm run dev
```

✅ You should see: `Local: http://localhost:5173`

### Step 5: Test in Browser

1. Open `http://localhost:5173`
2. Go to Air Freight Inquiry Form
3. Select currency (USD, EUR, etc.)
4. Enter rate amount
5. Watch it convert to INR automatically! 🎉

## Option 2: Docker (Recommended for Production)

### One-Command Start

```bash
cd currency_service
docker-compose up -d
```

That's it! Service runs on `http://localhost:5001`

### Test

```bash
curl http://localhost:5001/health
```

## Option 3: Using Docker with Node.js Backend

```bash
# Start currency service in background
cd currency_service
docker-compose up -d

# Start Node.js backend normally
cd ../rag_backend
npm run dev

# Start Frontend
cd ../Frontend
npm run dev
```

## Common Commands

```bash
# Check Python version
python --version

# Install dependencies (if not done)
pip install -r requirements.txt

# Start service
python app.py

# Test service is running
curl http://localhost:5001/health

# Test conversion
curl "http://localhost:5001/api/exchange-rate?from=USD&to=INR"

# View cache status
curl http://localhost:5001/api/cache-status

# Stop Docker service
docker-compose down
```

## Verify Everything Works

### Check Service is Responding

```bash
curl http://localhost:5001/health
# Should return: {"status": "healthy", ...}
```

### Check Backend Integration

```bash
curl http://localhost:5000/api/currency/exchange-rate?from=USD&to=INR
# Should return: {"status": "success", "rate": 83.45, ...}
```

### Check Frontend Integration

1. Open browser console (F12)
2. Look for green logs: `[Currency] Backend conversion: ...`
3. Form should show converted INR amounts

## Troubleshooting

### Python won't start
```bash
# Check version
python --version  # Should be 3.11+

# Reinstall dependencies
pip install --upgrade -r requirements.txt

# Run with debug info
set FLASK_ENV=development
python app.py
```

### "Module not found" error
```bash
# Make sure you're in virtual environment
source venv/bin/activate  # Mac/Linux
venv\Scripts\activate     # Windows

# Reinstall
pip install -r requirements.txt
```

### Port already in use (5001)
```bash
# Find what's using port 5001
# Windows:
netstat -ano | findstr :5001

# Mac/Linux:
lsof -i :5001

# Either kill the process or use different port:
set PORT=5002
python app.py
```

### Backend can't reach Python service
```bash
# Make sure both are running:
curl http://localhost:5001/health      # Python
curl http://localhost:5000/api/test    # Node.js

# Check .env has correct URL:
# CURRENCY_SERVICE_URL="http://localhost:5001"
```

## Next Steps

After verification:

1. **Read full guide**: See `README.md`
2. **Setup monitoring**: Check `YFINANCE_INTEGRATION_GUIDE.md`
3. **Deploy**: Use Docker for production
4. **Configure**: Adjust cache/log settings in `.env`

## Support

Need help?

1. Check service logs: `python app.py` output
2. Test health: `curl http://localhost:5001/health`
3. View cache: `curl http://localhost:5001/api/cache-status`
4. Check browser console: F12 → Console → look for `[Currency]` logs

---

🎉 You're ready to use production-grade yfinance currency conversion!
