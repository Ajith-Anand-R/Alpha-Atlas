param([switch]$Debug)

$ErrorActionPreference = 'Stop'
$desktop = Join-Path (Split-Path -Parent $PSScriptRoot) 'apps/desktop'
$src = Join-Path $desktop 'src-tauri/android'
$generated = Join-Path $desktop 'src-tauri/gen/android/app/src/main'
if (-not (Test-Path (Join-Path $generated AndroidManifest.xml))) {
    Push-Location $desktop
    try {
        npm run tauri -- android init
        if ($LASTEXITCODE) { throw 'Android project initialization failed.' }
    } finally { Pop-Location }
}

Copy-Item -LiteralPath (Join-Path $src 'MainActivity.kt') -Destination (Join-Path $generated 'java/com/alphaatlas/desktop/MainActivity.kt')
$xmlDir = Join-Path $generated 'res/xml'
New-Item -ItemType Directory -Force $xmlDir | Out-Null
Copy-Item -LiteralPath (Join-Path $src 'atlas_backup_rules.xml'),(Join-Path $src 'atlas_data_extraction_rules.xml') -Destination $xmlDir
$manifest = Join-Path $generated 'AndroidManifest.xml'
$text = [IO.File]::ReadAllText($manifest)
if ($text -notmatch 'android.permission.ACCESS_LOCAL_NETWORK') {
    $permission = '<uses-permission android:name="android.permission.INTERNET" />'
    $text = $text.Replace($permission, $permission + [Environment]::NewLine +
        '    <uses-permission android:name="android.permission.ACCESS_LOCAL_NETWORK" />')
}
if ($text -notmatch 'android:fullBackupContent=') {
    $backupAttributes = @(
        '<application'
        '        android:fullBackupContent="@xml/atlas_backup_rules"'
        '        android:dataExtractionRules="@xml/atlas_data_extraction_rules"'
    ) -join [Environment]::NewLine
    $text = $text.Replace('<application', $backupAttributes)
}
[IO.File]::WriteAllText($manifest, $text)

Push-Location $desktop
try {
    $options = @('android','build','--target','aarch64','--apk')
    if ($Debug) { $options += '--debug' }
    npm run tauri -- @options
    if ($LASTEXITCODE) { throw 'Atlas Android build failed.' }
} finally { Pop-Location }
