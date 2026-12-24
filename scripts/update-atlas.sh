#!/usr/bin/env bash
set -euo pipefail
umask 077

release=${1:?SHA-256 checksum required}
[[ $release =~ ^[a-f0-9]{64}$ ]]
[[ $(uname -m) = aarch64 ]]
[[ $(sha256sum alpha-atlas-cloud-api | cut -d ' ' -f 1) = "$release" ]]
stage=$PWD
cloud="$HOME/cloudhub"
atlas="$cloud/data/hosted_apps/alpha-atlas"
registry="$cloud/data/cloudhub.db"
log="$cloud/logs/apps/alpha-atlas.log"
port=9101
health="http://127.0.0.1:$port/health"

cd "$atlas"
mkdir deploy.lock
trap 'rmdir deploy.lock' EXIT
old_target=$(readlink current)
[[ $old_target =~ ^releases/[a-f0-9]{64}$ ]]
old_pid=$(sqlite3 -readonly "$registry" "SELECT pid FROM apps WHERE id='alpha-atlas' AND port=9101 AND status='running';")
[[ $old_pid =~ ^[1-9][0-9]*$ ]]
[[ $(readlink "/proc/$old_pid/exe") = "$atlas/$old_target" ]]
if [[ "releases/$release" = "$old_target" ]]; then
    curl -fsS --max-time 2 "$health"
    exit 0
fi

install -m 700 "$stage/alpha-atlas-cloud-api" "releases/$release"
./current backup "backups/pre-update-$(date -u +%Y%m%dT%H%M%SZ).sqlite3"

switch_to() {
    ln -s "$1" deploy.lock/current
    mv -Tf deploy.lock/current current
}

start_atlas() {
    PORT=$port nohup ./current serve >>"$log" 2>&1 </dev/null &
    pid=$!
    for attempt in {1..15}; do
        [[ $(readlink "/proc/$pid/exe" 2>/dev/null || true) = "$atlas/$(readlink current)" ]] &&
            curl -fsS --max-time 2 "$health" 2>/dev/null && return 0
        kill -0 "$pid" 2>/dev/null || return 1
        sleep 1
    done
    return 1
}

record_pid() {
    sqlite3 -cmd '.timeout 5000' "$registry" "
        UPDATE apps SET status='running',pid=$pid,last_started_at=unixepoch(),
        restart_count=restart_count+1 WHERE id='alpha-atlas' AND pid=$old_pid;
        SELECT changes();" | grep -qx 1
}

kill -TERM "$old_pid"
for attempt in {1..15}; do
    [[ $(readlink "/proc/$old_pid/exe" 2>/dev/null || true) != "$atlas/$old_target" ]] && break
    sleep 1
done
[[ $(readlink "/proc/$old_pid/exe" 2>/dev/null || true) != "$atlas/$old_target" ]]

switch_to "releases/$release"
if start_atlas && record_pid; then
    printf '\nActivated %s (PID %s)\n' "$release" "$pid"
    exit 0
fi

if [[ $(readlink "/proc/$pid/exe" 2>/dev/null || true) = "$atlas/releases/$release" ]]; then
    kill -TERM "$pid"
    wait "$pid" || true
fi
switch_to "$old_target"
if start_atlas && record_pid; then
    printf '\nUpgrade failed. Previous release restored.\n' >&2
else
    printf '\nUpgrade and automatic rollback failed. Inspect %s.\n' "$log" >&2
fi
exit 1
