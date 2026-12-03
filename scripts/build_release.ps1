$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Conf = Get-Content "src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json
$Version = $Conf.version
Write-Host "=== Building Notera v$Version ===" -ForegroundColor Cyan

Write-Host "[1/5] Building notera.exe..." -ForegroundColor Yellow
cargo build --release -p notera --features tauri/custom-protocol
$AppExe = Join-Path $Root "target/release/notera.exe"
if (-not (Test-Path $AppExe)) { throw "notera.exe not found at $AppExe" }

Write-Host "[2/5] Packing sealed zstd payload..." -ForegroundColor Yellow
$StageDir = Join-Path $Root "target/payload-stage"
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
New-Item -ItemType Directory -Path $StageDir | Out-Null
Copy-Item $AppExe (Join-Path $StageDir "notera.exe")
if (Test-Path (Join-Path $Root "LICENSE")) {
    Copy-Item (Join-Path $Root "LICENSE") (Join-Path $StageDir "LICENSE")
}

$PayloadOut = Join-Path $Root "target/notera-payload.bin"
cargo run --release -p notera-installer-core --bin notera-pack -- `
    --input $StageDir `
    --output $PayloadOut `
    --version $Version

Write-Host "[3/5] Building notera-setup.exe..." -ForegroundColor Yellow
$env:NOTERA_PAYLOAD_PATH = $PayloadOut
cargo build --release -p notera-setup --features tauri/custom-protocol
$SetupRaw = Join-Path $Root "target/release/notera-setup.exe"
if (-not (Test-Path $SetupRaw)) { throw "notera-setup.exe not found at $SetupRaw" }

Write-Host "[4/5] Packaging dist-release..." -ForegroundColor Yellow
$DistDir = Join-Path $Root "dist-release"
if (Test-Path $DistDir) { Remove-Item -Recurse -Force $DistDir }
New-Item -ItemType Directory -Path $DistDir | Out-Null

$SetupName = "Notera-$Version-setup.exe"
$SetupOut = Join-Path $DistDir $SetupName
Copy-Item $SetupRaw $SetupOut

$Sha256 = (Get-FileHash -Algorithm SHA256 $SetupOut).Hash.ToLowerInvariant()
Set-Content -Path "$SetupOut.sha256" -Value $Sha256 -NoNewline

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
