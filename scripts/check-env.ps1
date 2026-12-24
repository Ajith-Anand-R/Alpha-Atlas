# Alpha Atlas — Environment Doctor (Windows PowerShell)

$ErrorActionPreference = "Continue"

function Check-Tool {
    param([string]$Name, [string]$VersionArgs = "--version")
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) {
        $out = (& $Name $VersionArgs 2>&1 | Select-Object -First 1)
        Write-Host ("[OK]   {0,-16} {1}" -f $Name, $out) -ForegroundColor Green
    } else {
        Write-Host ("[MISS] {0,-16} not found on PATH" -f $Name) -ForegroundColor Yellow
    }
}

Write-Host "=== Core Toolchains ===" -ForegroundColor Cyan
Check-Tool "rustc" "--version"
Check-Tool "cargo" "--version"
Check-Tool "rustup" "--version"
Check-Tool "git" "--version"
Check-Tool "node" "--version"
Check-Tool "java" "-version"

Write-Host "`n=== Cargo Quality & Build Tools ===" -ForegroundColor Cyan
Check-Tool "cargo-nextest" "--version"
Check-Tool "cargo-audit" "--version"
Check-Tool "cargo-deny" "--version"
Check-Tool "cargo-bloat" "--version"
Check-Tool "cargo-llvm-cov" "--version"
Check-Tool "cargo-outdated" "--version"
Check-Tool "cargo-ndk" "--version"
Check-Tool "cargo-tauri" "--version"
Check-Tool "dx" "--version"

Write-Host "`n=== Android Tools ===" -ForegroundColor Cyan
Check-Tool "adb" "--version"
Write-Host ("ANDROID_HOME     = {0}" -f $env:ANDROID_HOME)
Write-Host ("ANDROID_NDK_HOME = {0}" -f $env:ANDROID_NDK_HOME)
Write-Host ("JAVA_HOME        = {0}" -f $env:JAVA_HOME)

Write-Host "`n=== Rust Installed Targets (active toolchain) ===" -ForegroundColor Cyan
rustup target list --installed

Write-Host "`n=== WebView2 Runtime ===" -ForegroundColor Cyan
$wv2 = Get-ItemProperty -Path "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty pv
if ($wv2) {
    Write-Host "[OK]   WebView2         $wv2" -ForegroundColor Green
} else {
    Write-Host "[MISS] WebView2         not detected" -ForegroundColor Yellow
}

Write-Host "`n=== Alpha Cloud Repo ===" -ForegroundColor Cyan
if (Test-Path "C:\Users\ajith\Desktop\Alpha Cloud") {
    Write-Host "[OK]   Alpha Cloud      C:\Users\ajith\Desktop\Alpha Cloud" -ForegroundColor Green
} else {
    Write-Host "[MISS] Alpha Cloud      not found at C:\Users\ajith\Desktop\Alpha Cloud" -ForegroundColor Yellow
}
