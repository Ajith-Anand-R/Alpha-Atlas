param(
    [string]$Server = "u0_a218@192.168.29.30",
    [int]$SshPort = 8022,
    [string]$SshKey = "$env:USERPROFILE/.ssh/cloudhub_ed25519",
    [switch]$Update,
    [string]$Binary = "target/server-android/aarch64-linux-android/release/alpha-atlas-cloud-api"
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Push-Location $repo
try {
    $sshArgs = @('-i', $SshKey, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes')
    $release = (Get-FileHash -Algorithm SHA256 -LiteralPath $Binary).Hash.ToLowerInvariant()
    $stage = "atlas-stage-$([guid]::NewGuid().ToString('N'))"
    ssh @sshArgs -p $SshPort $Server "umask 077; mkdir ~/$stage"
    if ($LASTEXITCODE) { throw 'Could not create the private staging directory.' }
    $script = if ($Update) { 'update-atlas.sh' } else { 'activate-atlas.sh' }
    $uploads = @($Binary, "scripts/$script")
    $stagedFiles = @('alpha-atlas-cloud-api', $script)
    if (-not $Update) {
        $exports = @('Ajith_LeetCode_History.json', 'Atlas.json')
        $uploads += $exports
        $stagedFiles += $exports
    }
    scp @sshArgs -P $SshPort @uploads "${Server}:~/$stage/"
    if ($LASTEXITCODE) { throw "Upload failed. Staging directory is ~/$stage." }
    ssh @sshArgs -p $SshPort $Server "cd ~/$stage && bash $script $release"
    if ($LASTEXITCODE) { throw "Activation failed. Staging directory is ~/$stage." }
    $stagedPaths = ($stagedFiles | ForEach-Object { "~/$stage/$_" }) -join ' '
    ssh @sshArgs -p $SshPort $Server "rm -- $stagedPaths && rmdir ~/$stage"
    if ($LASTEXITCODE) { throw "Activation passed but staging cleanup failed at ~/$stage." }
} finally {
    Pop-Location
}
