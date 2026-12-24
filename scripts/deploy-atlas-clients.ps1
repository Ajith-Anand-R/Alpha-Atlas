param(
    [string]$Server = 'u0_a218@192.168.29.30',
    [int]$SshPort = 8022,
    [string]$SshKey = "$env:USERPROFILE/.ssh/cloudhub_ed25519"
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$local = Join-Path $root 'target/signed-clients'
$names = @('Alpha Atlas.exe', 'alpha-atlas-arm64.apk', 'alpha-atlas-windows-publisher.cer')
$checksums = foreach ($name in $names) {
    $digest = (Get-FileHash -LiteralPath (Join-Path $local $name) -Algorithm SHA256).Hash.ToLowerInvariant()
    "$digest  $name"
}
$manifest = Join-Path $local 'SHA256SUMS'
[IO.File]::WriteAllText($manifest, ($checksums -join "`n") + "`n", [Text.Encoding]::ASCII)

$opts = @('-i', $SshKey, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes')
$date = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$release = "clients-$date"
$stage = "stage-$([guid]::NewGuid().ToString('N'))"
$remote = '~/cloudhub/data/hosted_apps/alpha-atlas/client-releases'
ssh @opts -p $SshPort $Server "set -eu; umask 077; mkdir -p $remote; mkdir $remote/$stage"
if ($LASTEXITCODE) { throw 'Could not create the private client release staging directory.' }

$paths = @($names | ForEach-Object { Join-Path $local $_ }) + @($manifest)
scp @opts -P $SshPort @paths "${Server}:$remote/$stage/"
if ($LASTEXITCODE) { throw "Client upload failed. Check private staging directory $stage." }

ssh @opts -p $SshPort $Server "set -eu; cd $remote; test ! -e $release; (cd $stage && sha256sum -c SHA256SUMS && chmod 600 -- *); mv $stage $release"
if ($LASTEXITCODE) { throw "Client verification failed. Check private staging directory $stage." }
Write-Output "$remote/$release"
