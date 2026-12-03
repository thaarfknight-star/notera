$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Conf = Get-Content "src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json
$Version = $Conf.version
Write-Host "=== Building Notera v$Version (Unified Custom Setup + Updater) ===" -ForegroundColor Cyan

# 1. Build main notera.exe & notera-pack.exe in release profile with custom-protocol
Write-Host "[1/5] Building notera.exe & notera-pack.exe..." -ForegroundColor Yellow
cargo build --release -p notera --features custom-protocol
cargo build --release -p notera-installer-core --bin notera-pack

$AppExe = Join-Path $Root "target\release\notera.exe"
$PackExe = Join-Path $Root "target\release\notera-pack.exe"
if (-not (Test-Path $AppExe)) { throw "notera.exe not found at $AppExe" }
if (-not (Test-Path $PackExe)) { throw "notera-pack.exe not found at $PackExe" }

# 2. Pack sealed zstd payload using positional args: <app> <version> <out> <dest=src>...
Write-Host "[2/5] Packing sealed zstd payload..." -ForegroundColor Yellow
$PayloadOut = Join-Path $Root "target\release\notera-payload.bin"
if (Test-Path $PayloadOut) { Remove-Item -Force $PayloadOut }

$PackArgs = @("Notera", $Version, $PayloadOut, "notera.exe=$AppExe")
if (Test-Path (Join-Path $Root "LICENSE")) {
    $PackArgs += "LICENSE=$(Join-Path $Root 'LICENSE')"
} elseif (Test-Path (Join-Path $Root "README.md")) {
    $PackArgs += "README.md=$(Join-Path $Root 'README.md')"
}
& $PackExe @PackArgs
if ($LASTEXITCODE -ne 0) { throw "notera-pack failed with exit code $LASTEXITCODE" }
if (-not (Test-Path $PayloadOut)) { throw "Payload file was not created at $PayloadOut" }
$PayloadBytes = (Get-Item $PayloadOut).Length
if ($PayloadBytes -lt 100000) { throw "Payload file is unexpectedly small ($PayloadBytes bytes) — aborting!" }
Write-Host ("Packed sealed payload: {0:N2} MB ($PayloadBytes bytes)" -f ($PayloadBytes/1MB)) -ForegroundColor Cyan

# 3. Build unified notera-setup.exe embedding the sealed payload
Write-Host "[3/5] Building notera-setup.exe..." -ForegroundColor Yellow
$env:NOTERA_PAYLOAD_PATH = (Resolve-Path $PayloadOut).Path
cargo build --release -p notera-setup --features custom-protocol
$SetupRaw = Join-Path $Root "target\release\notera-setup.exe"
if (-not (Test-Path $SetupRaw)) { throw "notera-setup.exe not found at $SetupRaw" }

# 4. Copy to dist-release & compute SHA-256
Write-Host "[4/5] Packaging dist-release..." -ForegroundColor Yellow
$DistDir = Join-Path $Root "dist-release"
if (Test-Path $DistDir) { Remove-Item -Recurse -Force $DistDir }
New-Item -ItemType Directory -Path $DistDir | Out-Null

$SetupName = "Notera-$Version-setup.exe"
$SetupOut = Join-Path $DistDir $SetupName
Copy-Item $SetupRaw $SetupOut

$Sha256 = (Get-FileHash -Algorithm SHA256 $SetupOut).Hash.ToLowerInvariant()
Set-Content -Path "$SetupOut.sha256" -Value $Sha256 -NoNewline

# 5. Sign with Tauri minisign key if configured
Write-Host "[5/5] Signing $SetupName..." -ForegroundColor Yellow
if (-not [string]::IsNullOrWhiteSpace($env:TAURI_SIGNING_PRIVATE_KEY)) {
    $CleanKey = ($env:TAURI_SIGNING_PRIVATE_KEY -replace '\s+', '')
    $SignArgs = @("tauri", "signer", "sign", "--private-key", $CleanKey)
    if (-not [string]::IsNullOrWhiteSpace($env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD)) {
        $SignArgs += @("--password", $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD)
    }
    $SignArgs += $SetupOut
    & npx @SignArgs
    if ($LASTEXITCODE -ne 0) { throw "tauri signer sign failed with exit code $LASTEXITCODE" }
} else {
    Write-Warning "TAURI_SIGNING_PRIVATE_KEY not set — skipping signature."
}

$AppBytes = (Get-Item $AppExe).Length
$SetupBytes = (Get-Item $SetupOut).Length
Write-Host ("=== Build Complete: notera.exe = {0:N2} MB | {1} = {2:N2} MB | sha256={3} ===" -f ($AppBytes/1MB), $SetupName, ($SetupBytes/1MB), $Sha256) -ForegroundColor Green
