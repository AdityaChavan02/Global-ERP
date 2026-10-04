# eSSL Simulator Script for Local Testing
# This script mimics what the physical eSSL machine does automatically.
# It sends a fake attendance punch to your local backend API.

$Endpoint = "http://localhost:5005/iclock/cdata"

# Format required by ADMS: 
# USERID    YYYY-MM-DD HH:MM:SS    STATUS    VERIFY_MODE
# We will use EMP001 (Pravin Guthe) marking a punch right now.
$TimeStamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
$Payload = "EMP001	$TimeStamp	0	1"

Write-Host "=== eSSL Simulator ===" -ForegroundColor Cyan
Write-Host "Sending fake punch to: $Endpoint"
Write-Host "Payload:"
Write-Host $Payload -ForegroundColor Yellow

try {
    $Response = Invoke-RestMethod -Uri $Endpoint -Method Post -Body $Payload -ContentType "text/plain"
    Write-Host "
Response from backend:" -ForegroundColor Green
    Write-Host $Response
} catch {
    Write-Host "
ERROR: Could not reach backend. Is docker running?" -ForegroundColor Red
    Write-Host $_.Exception.Message
}
