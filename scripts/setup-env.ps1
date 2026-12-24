# Alpha Atlas — Session Environment Setup (Windows PowerShell)
# Usage: . .\scripts\setup-env.ps1

$ErrorActionPreference = "Stop"

# Android SDK & NDK
$defaultSdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
if (-not $env:ANDROID_HOME -and (Test-Path $defaultSdk)) {
    $env:ANDROID_HOME = $defaultSdk
}
if (-not $env:ANDROID_SDK_ROOT -and $env:ANDROID_HOME) {
    $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
}

if ($env:ANDROID_HOME) {
    $ndkRoot = Join-Path $env:ANDROID_HOME "ndk"
    if (Test-Path $ndkRoot) {
        $latestNdk = Get-ChildItem $ndkRoot -Directory | Sort-Object Name -Descending | Select-Object -First 1
        if ($latestNdk) {
            $env:ANDROID_NDK_HOME = $latestNdk.FullName
            $env:NDK_HOME = $latestNdk.FullName
        }
    }

    $platformTools = Join-Path $env:ANDROID_HOME "platform-tools"
    if ((Test-Path $platformTools) -and ($env:PATH -notlike "*$platformTools*")) {
        $env:PATH = "$platformTools;$env:PATH"
    }

    $cmdlineTools = Join-Path $env:ANDROID_HOME "cmdline-tools\latest\bin"
    if ((Test-Path $cmdlineTools) -and ($env:PATH -notlike "*$cmdlineTools*")) {
        $env:PATH = "$cmdlineTools;$env:PATH"
    }
}

# Java JDK
if (-not $env:JAVA_HOME) {
    $jdk = Get-ChildItem "C:\Program Files\Microsoft\jdk-*" -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | Select-Object -First 1
    if ($jdk) {
        $env:JAVA_HOME = $jdk.FullName
    }
}

# Cargo bin
$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if ((Test-Path $cargoBin) -and ($env:PATH -notlike "*$cargoBin*")) {
    $env:PATH = "$cargoBin;$env:PATH"
}

Write-Host "Alpha Atlas environment configured for this session." -ForegroundColor Green
Write-Host "  ANDROID_HOME     = $($env:ANDROID_HOME)"
Write-Host "  ANDROID_NDK_HOME = $($env:ANDROID_NDK_HOME)"
Write-Host "  JAVA_HOME        = $($env:JAVA_HOME)"
