param(
    [ValidateSet('Both','Windows','Android')][string]$Platform = 'Both',
    [string]$WindowsThumbprint,
    [string]$AndroidKeystore = "$env:USERPROFILE/.android/debug.keystore",
    [string]$AndroidAlias = 'androiddebugkey',
    [string]$AndroidStorePasswordEnvironment = 'ATLAS_ANDROID_STORE_PASSWORD',
    [string]$AndroidKeyPasswordEnvironment = 'ATLAS_ANDROID_KEY_PASSWORD'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tauri = Join-Path $root 'apps/desktop/src-tauri'
$target = Join-Path $root 'target/signed-clients'
New-Item -ItemType Directory -Force $target | Out-Null

if ($Platform -ne 'Android') {
    $certificates = Get-ChildItem Cert:/CurrentUser/My -CodeSigningCert
    $cert = if ($WindowsThumbprint) {
        $certificates | Where-Object Thumbprint -eq $WindowsThumbprint | Select-Object -First 1
    } else {
        $certificates | Where-Object Subject -eq 'CN=Alpha Atlas Personal Release' |
            Sort-Object NotAfter -Descending | Select-Object -First 1
    }
    if (-not $cert -or -not $cert.HasPrivateKey) { throw 'Atlas Windows signing certificate is missing.' }
    $exe = Join-Path $target 'Alpha Atlas.exe'
    Copy-Item -LiteralPath (Join-Path $tauri 'target/release/alpha-atlas-desktop.exe') -Destination $exe
    Set-AuthenticodeSignature -FilePath $exe -Certificate $cert -HashAlgorithm SHA256 | Out-Null
    $signature = Get-AuthenticodeSignature -FilePath $exe
    if ($signature.SignerCertificate.Thumbprint -ne $cert.Thumbprint -or $signature.Status -notin @('Valid','NotTrusted','UnknownError')) {
        throw "Windows signature verification returned $($signature.Status)."
    }
    Export-Certificate -Cert $cert -FilePath (Join-Path $target 'alpha-atlas-windows-publisher.cer') | Out-Null
    $signature | Select-Object Status, StatusMessage
}

if ($Platform -ne 'Windows') {
    $apk = Get-ChildItem -LiteralPath (Join-Path $tauri 'gen/android/app/build/outputs/apk') -Filter '*.apk' -Recurse |
        Where-Object { $_.Directory.Name -eq 'release' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $apk) { throw 'Build the Android release APK before signing.' }
    $tools = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory |
        Where-Object { Test-Path (Join-Path $_.FullName 'apksigner.bat') } | Sort-Object Name -Descending | Select-Object -First 1
    if (-not $tools) { throw 'Android build-tools with apksigner is required.' }
    $signer = Join-Path $tools.FullName 'apksigner.bat'
    $output = Join-Path $target 'alpha-atlas-arm64.apk'
    $debugIdentity = (Resolve-Path -LiteralPath $AndroidKeystore).Path -eq "$env:USERPROFILE\.android\debug.keystore"
    $storePass = if ($debugIdentity) { 'pass:android' } else { "env:$AndroidStorePasswordEnvironment" }
    $keyPass = if ($debugIdentity) { 'pass:android' } else { "env:$AndroidKeyPasswordEnvironment" }
    & $signer sign --ks $AndroidKeystore --ks-key-alias $AndroidAlias --ks-pass $storePass --key-pass $keyPass --out $output $apk.FullName
    if ($LASTEXITCODE) { throw 'APK signing failed.' }
    & $signer verify --print-certs $output
    if ($LASTEXITCODE) { throw 'APK signature verification failed.' }
}
