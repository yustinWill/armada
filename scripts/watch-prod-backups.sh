#!/usr/bin/env bash
# On staging, as root, each morning (docs/BACKUP.md, setup step 3): post to Discord when the newest production dump
# pulled here is over 26 hours old. That covers two failures nothing else reports: production's scheduler not running
# (no dump made) and the nightly pull failing. rsync -a keeps each dump's own time, so the age is production's.
# Args: the pulled folder, and a root-only file holding the production channel's webhook URL.
set -uo pipefail
DIR=${1:-/root/armada-prod-backups} URL_FILE=${2:-/root/armada-prod-alert.url} MAX_MIN=${MAX_MIN:-1560}

[ -n "$(find "$DIR" -name '*.sql.gz' -size +1k -mmin -"$MAX_MIN" 2>/dev/null)" ] && exit 0

newest=$(TZ=UTC find "$DIR" -name '*.sql.gz' -size +1k -printf '%TY-%Tm-%Td %TH:%TM UTC\n' 2>/dev/null | sort | tail -1)
msg="armada production: no backup newer than $((MAX_MIN / 60)) h in $DIR on staging (newest: ${newest:-none}). Check production's scheduler (crontab -u www-data -l) and the nightly pull (docs/BACKUP.md)."
[ -r "$URL_FILE" ] || { echo "$msg (no $URL_FILE, so not posted)"; exit 1; }
curl -fsS -m 10 -H 'Content-Type: application/json' -d "{\"content\":\"$msg\"}" "$(cat "$URL_FILE")" >/dev/null
