# Makes the key that signs the app for the Play Store. Run it once, yourself, and keep two copies of the .jks file and the password.
$dir = Join-Path $PSScriptRoot "android"
if (Test-Path (Join-Path $dir "upload-key.jks")) { throw "A key already exists. Do not replace it." }
$secure = Read-Host "Choose a password (at least 6 characters)" -AsSecureString
$env:UPLOAD_PASS = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
try {
  & "C:\Users\Aditya\android-tools\jdk\bin\keytool.exe" -genkeypair -keystore (Join-Path $dir "upload-key.jks") -storepass:env UPLOAD_PASS -keypass:env UPLOAD_PASS -alias upload -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=ClusterHR, C=IN"
  if ($LASTEXITCODE -ne 0) { throw "The key was not made." }
  Set-Content -Path (Join-Path $dir "keystore.properties") -Value "storeFile=upload-key.jks`nstorePassword=$env:UPLOAD_PASS`nkeyAlias=upload" -Encoding ascii
  Write-Output "Done. Now back up mobile\android\upload-key.jks and your password."
} finally { Remove-Item Env:UPLOAD_PASS }
