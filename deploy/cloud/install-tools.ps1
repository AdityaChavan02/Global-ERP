# Installs Node.js, the Google Cloud CLI and the Firebase CLI into D:\tools, without administrator rights, from their
# official download addresses, and adds them to this user's PATH. Safe to run again.
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Tools = "D:\tools"
$Down = "$Tools\downloads"
New-Item -ItemType Directory -Force $Down | Out-Null
$env:TEMP = $Down; $env:TMP = $Down

if (-not (Test-Path "$Tools\node\node.exe")) {
    $base = "https://nodejs.org/dist/latest-v22.x"
    $sums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content -split "`n"
    $entry = $sums | Where-Object { $_ -match 'win-x64\.zip' } | Select-Object -First 1
    $expected, $name = $entry.Trim() -split '\s+'
    Write-Host "Downloading $name"
    curl.exe -sSfL "$base/$name" -o "$Down\$name"
    $actual = (Get-FileHash "$Down\$name" -Algorithm SHA256).Hash.ToLower()
    if ($actual -ne $expected) { throw "Node.js download does not match its published checksum." }
    tar.exe -xf "$Down\$name" -C $Tools
    Rename-Item "$Tools\$($name -replace '\.zip$','')" "node"
}
if (-not (Test-Path "$Tools\google-cloud-sdk\bin\gcloud.cmd")) {
    Write-Host "Downloading the Google Cloud CLI"
    curl.exe -sSfL "https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-windows-x86_64-bundled-python.zip" -o "$Down\gcloud.zip"
    tar.exe -xf "$Down\gcloud.zip" -C $Tools
}
$env:Path = "$Tools\node;$env:Path"
$env:npm_config_cache = "$Tools\npm-cache"
if (-not (Test-Path "$Tools\node\firebase.cmd")) {
    Write-Host "Installing firebase-tools"
    & "$Tools\node\npm.cmd" install -g firebase-tools --prefix "$Tools\node" --no-fund --no-audit
}

$user = [Environment]::GetEnvironmentVariable("Path", "User")
foreach ($dir in "$Tools\node", "$Tools\google-cloud-sdk\bin") {
    if (($user -split ';') -notcontains $dir) { $user = "$($user.TrimEnd(';'));$dir" }
}
[Environment]::SetEnvironmentVariable("Path", $user, "User")

"node " + (& "$Tools\node\node.exe" --version)
"firebase " + (& "$Tools\node\firebase.cmd" --version)
(& "$Tools\google-cloud-sdk\bin\gcloud.cmd" --version | Select-Object -First 1)
