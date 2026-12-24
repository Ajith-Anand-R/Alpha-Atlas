#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
umask 077
export PATH="/data/data/com.termux/files/usr/bin:$PATH"

cloud="$HOME/cloudhub"
atlas="$cloud/data/hosted_apps/alpha-atlas"
registry="$cloud/data/cloudhub.db"
log="$cloud/logs/apps/alpha-atlas.log"
health=http://127.0.0.1:9101/health

cd "$atlas"
mkdir deploy.lock 2>/dev/null || exit 0
trap 'rmdir deploy.lock' EXIT

# Honor a previous stop from Apps & Logs.
row=$(sqlite3 -readonly -cmd '.timeout 5000' "$registry"     "SELECT COUNT(*) FROM apps WHERE id='alpha-atlas' AND port=9101 AND status='running';")
[[ $row = 1 ]] || exit 0
if curl -fsS --max-time 2 "$health" >/dev/null 2>&1; then exit 0; fi

PORT=9101 nohup ./current serve >>"$log" 2>&1 </dev/null &
pid=$!
for attempt in {1..15}; do
    if curl -fsS --max-time 2 "$health" >/dev/null 2>&1; then
        sqlite3 -cmd '.timeout 5000' "$registry" "
            UPDATE apps SET pid=$pid,last_started_at=unixepoch(),restart_count=restart_count+1
            WHERE id='alpha-atlas' AND port=9101 AND status='running';"
        exit 0
    fi
    kill -0 "$pid" 2>/dev/null || exit 1
    sleep 1
done
kill -TERM "$pid" 2>/dev/null || true
exit 1
