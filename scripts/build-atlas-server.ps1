param([string]$NdkVersion = '28.2.13676358')

$ErrorActionPreference = 'Stop'
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
if (-not $sdk) { throw 'Set ANDROID_HOME to the installed Android SDK.' }
$llvm = Join-Path $sdk "ndk/$NdkVersion/toolchains/llvm/prebuilt/windows-x86_64/bin"
$clang = Join-Path $llvm 'aarch64-linux-android28-clang.cmd'
if (-not (Test-Path -LiteralPath $clang)) { throw "Android ARM64 linker missing at $clang." }
$env:CC_aarch64_linux_android = $clang
$env:AR_aarch64_linux_android = Join-Path $llvm 'llvm-ar.exe'
$env:CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER = $clang
$root = Split-Path -Parent $PSScriptRoot
$env:CARGO_TARGET_DIR = Join-Path $root 'target/server-android'

Push-Location $root
try {
    cargo build --locked --release --target aarch64-linux-android -p alpha-atlas-cloud-api
    if ($LASTEXITCODE) { throw "Android ARM64 server build failed ($LASTEXITCODE)." }
} finally {
    Pop-Location
}
