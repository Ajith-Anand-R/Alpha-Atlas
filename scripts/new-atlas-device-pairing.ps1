param(
    [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9 ._-]{1,60}$')][string]$Label,
    [string]$Endpoint = 'https://192.168.29.30:9443',
    [string]$Server = 'u0_a218@192.168.29.30',
    [int]$SshPort = 8022,
    [string]$SshKey = "$env:USERPROFILE/.ssh/cloudhub_ed25519"
)

$ErrorActionPreference = 'Stop'
$opts = @('-i', $SshKey, '-p', $SshPort, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes')
$root = '~/cloudhub/data/hosted_apps/alpha-atlas'
$certificate = (ssh @opts $Server "cat $root/config/ca.crt") -join "`n"
if ($LASTEXITCODE -or $certificate -notmatch 'BEGIN CERTIFICATE') { throw 'Atlas CA download failed.' }
$issued = ssh @opts $Server "cd $root && ./current issue-device '$Label'"
if ($LASTEXITCODE) { throw 'Atlas device enrollment failed.' }
$device = $issued | ConvertFrom-Json
if ($device.token -notmatch '^[0-9a-f]{64}$' -or $device.device_id -notmatch '^[0-9a-f]{24}$') {
    throw 'Unexpected Atlas device credential response.'
}
$destination = Join-Path $env:LOCALAPPDATA "atlas-device-$($device.device_id).json"
@{
    endpoint = $Endpoint
    certificate = $certificate + "`n"
    token = $device.token
    device_id = $device.device_id
    expires_at = $device.expires_at
} | ConvertTo-Json | Set-Content -LiteralPath $destination -Encoding utf8
Write-Output $destination
