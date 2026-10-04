# eSSL Simulator Script for Local Testing
# This script mimics what the physical eSSL machine does automatically.
# It sends a fake attendance punch to your local backend API.

# The real eSSL machine sends its Serial Number (SN) and the table name (ATTLOG) in the URL.
$Endpoint = "http://localhost:5005/iclock/cdata?SN=SIM-001&table=ATTLOG"

# Format required by ADMS: 
# USERID    YYYY-MM-DD HH:MM:SS    STATUS    VERIFY_MODE
# We will use EMP001 marking a punch right now.
$TimeStamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
$Payload = "EMP001	$TimeStamp	0	1"

Write-Host "=== eSSL Simulator ===" -ForegroundColor Cyan
Write-Host "Sending fake punch to: $Endpoint"
Write-Host "Payload: $Payload" -ForegroundColor Yellow

try {
    $Response = Invoke-RestMethod -Uri $Endpoint -Method Post -Body $Payload -ContentType "text/plain"
    Write-Host "
Response from backend:" -ForegroundColor Green
    Write-Host $Response
    Write-Host "
NOTE: If you just ran this for the first time, check the HRMS > Biometric Devices page! The system automatically registered 'SIM-001' as a new device. You must click 'Activate' on it before punches will show up in the main attendance logs." -ForegroundColor Magenta
} catch {
    Write-Host "
ERROR: Could not reach backend. Is docker running?" -ForegroundColor Red
    Write-Host $_.Exception.Message
}
