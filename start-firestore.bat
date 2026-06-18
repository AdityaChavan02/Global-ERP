@echo off
echo.
echo ========================================
echo   Starting Firebase Storage Emulator
echo ========================================
echo.
echo Emulator UI:     http://localhost:4000
echo Storage:         localhost:9199
echo.
echo (No Firestore - using PostgreSQL for data)
echo.
echo Press Ctrl+C to stop the emulator
echo.
firebase emulators:start --only storage
