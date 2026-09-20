# Deployment Checklist - yFinance Currency Service

Complete this checklist before deploying to production.

## Pre-Deployment (Development)

- [ ] Python service starts without errors
  ```bash
  cd currency_service
  python app.py
  # Should see: "Starting Currency Conversion Service on 0.0.0.0:5001"
  ```

- [ ] Test Python service directly
  ```bash
  curl http://localhost:5001/health
  curl "http://localhost:5001/api/exchange-rate?from=USD&to=INR"
  ```

- [ ] Node.js backend starts without errors
  ```bash
  cd rag_backend
  npm run dev
  # Should see: "Server running on port 5000"
  ```

- [ ] Test backend integration
  ```bash
  curl "http://localhost:5000/api/currency/exchange-rate?from=USD&to=INR"
  ```

- [ ] React frontend starts without errors
  ```bash
  cd Frontend
  npm run dev
  # Should see: "Local: http://localhost:5173"
  ```

- [ ] Test in browser
  - [ ] Open http://localhost:5173
  - [ ] Go to Air Freight Inquiry Form
  - [ ] Enter currency and rate
  - [ ] Verify conversion to INR happens
  - [ ] Check browser console (F12) for `[Currency]` logs

- [ ] All unit tests pass (if applicable)
  ```bash
  npm test
  ```

## Docker Pre-Deployment

- [ ] Docker is installed and running
  ```bash
  docker --version
  docker-compose --version
  ```

- [ ] Build Docker image
  ```bash
  cd currency_service
  docker build -t currency-service:latest .
  ```

- [ ] Run Docker container locally
  ```bash
  docker run -p 5001:5001 currency-service:latest
  # Or: docker-compose up -d
  ```

- [ ] Test containerized service
  ```bash
  curl http://localhost:5001/health
  ```

- [ ] Check Docker logs for errors
  ```bash
  docker logs currency-service
  ```

- [ ] Check memory/CPU usage is reasonable
  ```bash
  docker stats currency-service
  ```

## Configuration & Secrets

- [ ] `.env` file is NOT committed to git
  ```bash
  grep -r "\.env$" .gitignore  # Should be there
  ```

- [ ] All environment variables are set correctly
  - [ ] `CURRENCY_SERVICE_URL` in rag_backend/.env
  - [ ] `FLASK_ENV=production` in currency_service/.env
  - [ ] `CACHE_DURATION` is set appropriately (3600 for prod)
  - [ ] `ALLOWED_ORIGINS` includes production domain

- [ ] No secrets in code
  - [ ] No API keys hardcoded
  - [ ] No passwords in comments
  - [ ] No test credentials in production config

- [ ] Database connections (if applicable)
  - [ ] Connection string uses production database
  - [ ] Database credentials are in `.env`, not code

## Performance & Optimization

- [ ] Cache duration is appropriate
  - [ ] Development: 300-600 seconds
  - [ ] Production: 3600 seconds (1 hour)

- [ ] Logging level is set correctly
  - [ ] Development: `DEBUG` or `INFO`
  - [ ] Production: `WARNING` or `ERROR`

- [ ] CORS origins are restricted
  - [ ] Not `*` (wildcard)
  - [ ] Includes your domain(s)
  - [ ] Excludes unnecessary domains

- [ ] Docker image is optimized
  - [ ] Multi-stage build (check Dockerfile)
  - [ ] Only necessary dependencies included
  - [ ] Image size is reasonable (~500MB or less)

## Security

- [ ] HTTPS is enabled (for production)
  - [ ] SSL certificates are valid
  - [ ] Force HTTPS redirects

- [ ] CORS is properly configured
  - [ ] Specific origins (not wildcard)
  - [ ] Appropriate methods (GET, POST)
  - [ ] Credentials handled correctly

- [ ] Input validation is active
  - [ ] Currency codes validated
  - [ ] Amount values validated
  - [ ] No SQL injection vectors

- [ ] Error messages don't leak sensitive info
  - [ ] Stack traces not shown in production
  - [ ] Generic error messages to users

- [ ] Rate limiting is considered
  - [ ] Add if expecting high traffic
  - [ ] Configure in Python service or nginx

## Monitoring & Logging

- [ ] Logging is configured
  - [ ] Logs written to file (not just console)
  - [ ] Rotation configured (if needed)
  - [ ] Sensitive data not logged

- [ ] Health check endpoint works
  ```bash
  curl http://your-domain:5001/health
  ```

- [ ] Monitoring is set up
  - [ ] CPU usage monitored
  - [ ] Memory usage monitored
  - [ ] Response times tracked
  - [ ] Error rates tracked

- [ ] Alerts are configured
  - [ ] Service down alert
  - [ ] High memory usage alert
  - [ ] High error rate alert

## Infrastructure

### For Docker/Container Deployment

- [ ] Container registry configured (if using cloud)
  - [ ] Image pushed to registry
  - [ ] Registry credentials secure
  - [ ] Image versioning scheme defined

- [ ] Orchestration platform ready
  - [ ] Kubernetes cluster (if using K8s)
  - [ ] Docker Swarm configured (if using)
  - [ ] Cloud platform configured (if using)

- [ ] Volume/Storage configured
  - [ ] Logs directory mounted
  - [ ] Cache location (if persistent needed)

- [ ] Network configured
  - [ ] Port 5001 open for backend
  - [ ] Internal network between services
  - [ ] External access restricted

### For Linux Server Deployment

- [ ] Python 3.11+ installed
- [ ] Virtual environment set up
- [ ] Dependencies installed from requirements.txt
- [ ] Service runs on boot (systemd/supervisor)
- [ ] Reverse proxy configured (nginx/Apache)
- [ ] SSL certificates configured

## Deployment

### For Docker

- [ ] Push image to registry
  ```bash
  docker tag currency-service:latest your-registry/currency-service:latest
  docker push your-registry/currency-service:latest
  ```

- [ ] Deploy to orchestration platform
  ```bash
  kubectl apply -f deployment.yaml  # K8s
  docker service create ... # Docker Swarm
  # Or cloud platform UI
  ```

- [ ] Verify deployment
  ```bash
  curl https://your-domain/api/health
  ```

### For Linux Server

- [ ] Copy files to server
- [ ] Set up virtual environment
- [ ] Install dependencies
- [ ] Configure systemd service
- [ ] Start service
  ```bash
  systemctl start currency-service
  systemctl status currency-service
  ```

## Post-Deployment

- [ ] Service is running
  ```bash
  curl https://your-domain/api/health
  # Should return: {"status": "healthy", ...}
  ```

- [ ] Logs are available
  ```bash
  # Docker: docker logs currency-service
  # systemd: journalctl -u currency-service -f
  ```

- [ ] Can convert currencies
  ```bash
  curl -X POST https://your-domain/api/convert \
    -H "Content-Type: application/json" \
    -d '{"amount": 100, "from_currency": "USD", "to_currency": "INR"}'
  ```

- [ ] Node.js backend can reach it
  ```bash
  # Check backend logs for successful connections
  ```

- [ ] Frontend is working
  - [ ] Open https://your-domain
  - [ ] Go to forms
  - [ ] Test currency conversion
  - [ ] Check browser console for logs

- [ ] Monitoring is working
  - [ ] Logs are collecting
  - [ ] Metrics are being tracked
  - [ ] Alerts are triggered correctly

## Rollback Plan (Just in Case)

- [ ] Know how to revert deployment
  ```bash
  # Docker: docker-compose down && docker-compose up -d
  # K8s: kubectl rollout undo deployment/currency-service
  # systemd: systemctl stop currency-service && git revert
  ```

- [ ] Previous version available
  - [ ] Old Docker image tagged
  - [ ] Backup branch in git
  - [ ] Previous config backed up

- [ ] Rollback tested locally
  - [ ] Practice rollback process
  - [ ] Verify old version works

## Final Verification

### Production URLs

- [ ] Python service health: `https://your-domain:5001/health` ✓
- [ ] Backend endpoint: `https://your-domain/api/currency/exchange-rate?from=USD&to=INR` ✓
- [ ] Frontend: `https://your-domain` ✓

### Functionality

- [ ] Exchange rate retrieval works
- [ ] Currency conversion works
- [ ] Batch conversion works (if using)
- [ ] Cache is working (check status endpoint)
- [ ] Fallback API works (test if service slow/down)

### Performance

- [ ] Response time is acceptable (<1s)
- [ ] No timeout errors
- [ ] Cache hit rate is good (>70%)
- [ ] CPU usage is reasonable (<80%)
- [ ] Memory usage is stable (<500MB)

### Error Handling

- [ ] Invalid currency handled gracefully
- [ ] Invalid amount handled gracefully
- [ ] Service down gracefully falls back
- [ ] No 500 errors on normal failures
- [ ] Error messages are helpful

## Sign-Off

- [ ] All checks completed
- [ ] No critical issues found
- [ ] Team reviewed changes
- [ ] Ready for production

**Deployment Date**: _______________  
**Deployed By**: _______________  
**Approved By**: _______________  

## Post-Deployment Monitoring (First 24 hours)

- [ ] No unusual errors in logs
- [ ] Performance metrics look good
- [ ] No spike in error rates
- [ ] Users report conversions work
- [ ] No unexpected behavior

**Status**: ✅ Ready for Production

---

## Quick Reference

### Most Important Checks

1. ✅ Python service responds to health check
2. ✅ Backend can reach Python service
3. ✅ Frontend can reach backend
4. ✅ Conversions work end-to-end
5. ✅ Logging/monitoring active

### Troubleshooting During Deployment

| Issue | Check | Fix |
|-------|-------|-----|
| Service won't start | Python version | `python --version` |
| Port already in use | Process running | Kill or use different port |
| Connection refused | Service running | Start service |
| CORS error | ALLOWED_ORIGINS | Add domain to .env |
| Conversion fails | Backend logs | Check connection to Python |
| High latency | Cache status | Verify cache is working |
| 500 errors | Error logs | Check stack traces |

---

**Template Version**: 1.0.0  
**Last Updated**: June 2026
