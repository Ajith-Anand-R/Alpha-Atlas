#!/usr/bin/env bash
set -euo pipefail
umask 077

release=${1:?SHA-256 checksum required}
[[ $release =~ ^[a-f0-9]{64}$ ]]
[[ $(uname -m) = aarch64 ]]
[[ $(sha256sum alpha-atlas-cloud-api | cut -d ' ' -f 1) = "$release" ]]
stage=$PWD
cloud="$HOME/cloudhub"
apps="$cloud/data/hosted_apps"
atlas="$apps/alpha-atlas"
registry="$cloud/data/cloudhub.db"
app_id=alpha-atlas
port=9101
health="http://127.0.0.1:$port/health"
log="$cloud/logs/apps/$app_id.log"

[[ -f "$registry" ]]
mkdir -p "$apps" "$cloud/logs/apps"
[[ ! -L "$atlas" ]]
mkdir -p "$atlas/"{releases,config,data,backups}
mkdir "$atlas/deploy.lock"
trap 'rmdir "$atlas/deploy.lock"' EXIT

# Initial activation only. Verify that the registry and listener are free.
[[ $(sqlite3 -readonly "$registry" "SELECT COUNT(*) FROM apps WHERE id='alpha-atlas' OR port=9101;") = 0 ]]
if curl -sS --connect-timeout 2 "$health" >/dev/null 2>&1; then
    printf 'Port %s already has a listener\n' "$port" >&2
    exit 1
fi
[[ ! -e "$atlas/current" && ! -e "$atlas/data/atlas.db" ]]
install -m 700 "$stage/alpha-atlas-cloud-api" "$atlas/releases/$release"
ln -s "releases/$release" "$atlas/current"
cd "$atlas"
./current import "$stage/Ajith_LeetCode_History.json" "$stage/Atlas.json"
./current backup "backups/initial.sqlite3"

PORT=$port nohup ./current serve >>"$log" 2>&1 </dev/null &
pid=$!
registered=0
cleanup() {
    if [[ $registered = 0 ]]; then kill "$pid" 2>/dev/null || true; fi
    rmdir "$atlas/deploy.lock"
}
trap cleanup EXIT

for attempt in {1..15}; do
    if curl -fsS --max-time 2 "$health" >/dev/null; then break; fi
    kill -0 "$pid"
    sleep 1
done
curl -fsS --max-time 2 "$health"
# Termux home is controlled by the installation and contains no SQL quoting characters.
[[ $atlas =~ ^[a-zA-Z0-9_./-]+$ ]]
sqlite3 -cmd '.timeout 5000' "$registry" "
    BEGIN IMMEDIATE;
    INSERT INTO apps
        (id,name,runtime,command,cwd,port,health_path,status,pid,last_started_at,created_at)
    VALUES
        ('$app_id','Alpha Atlas','script','$atlas/current','$atlas',$port,'/health','running',$pid,unixepoch(),unixepoch());
    COMMIT;"
registered=1
printf '\nRegistered %s as Alpha Cloud app %s (PID %s)\n' "$release" "$app_id" "$pid"
