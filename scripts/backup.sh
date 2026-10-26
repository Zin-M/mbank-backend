#!/usr/bin/env bash
#
# Automated PostgreSQL backup for mbank-backend.
#
# This is run by the server's cron, NOT by the Node app, so a backup still
# happens even if the app is down or pm2 has crashed. Example crontab line
# (see docs/backup-and-restore.md for the full setup):
#
#   30 20 * * *  bash /home/deploy/mbank-backend/scripts/backup.sh >> /home/deploy/mbank-backups/backup.log 2>&1
#
# What one run does:
#   1. pg_dump the database (custom format, compressed)
#   2. check the dump can be read back (pg_restore --list)
#   3. encrypt it with age using only a PUBLIC key, so the server itself
#      cannot decrypt old backups if it is ever compromised
#   4. upload it off the server with rclone (daily/, plus weekly/ on Sundays)
#   5. delete old copies, locally and remotely
#   6. ping a healthcheck URL (optional) so a failed or missed run is noticed
#
# Settings are read from the environment first, then from the .env file in
# the repo root (the same file the app uses). All BACKUP_* settings are
# listed in .env.example.
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(dirname "$SCRIPT_DIR")"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"

# shellcheck source=lib/backup-common.sh source-path=SCRIPTDIR
source "$SCRIPT_DIR/lib/backup-common.sh"

# ---------------------------------------------------------------- settings --

DB_URL="$(env_get BACKUP_DATABASE_URL)"
[[ -n "$DB_URL" ]] || DB_URL="$(env_get DATABASE_URL)"
AGE_RECIPIENTS="$(env_get BACKUP_AGE_RECIPIENT)"
REMOTE="$(env_get BACKUP_RCLONE_REMOTE)"
BACKUP_DIR="$(env_get BACKUP_DIR "$HOME/mbank-backups")"
LOCAL_KEEP_DAYS="$(env_get BACKUP_LOCAL_KEEP_DAYS 3)"
REMOTE_DAILY_KEEP_DAYS="$(env_get BACKUP_REMOTE_DAILY_KEEP_DAYS 7)"
REMOTE_WEEKLY_KEEP_DAYS="$(env_get BACKUP_REMOTE_WEEKLY_KEEP_DAYS 35)"
HEALTHCHECK_URL="$(env_get BACKUP_HEALTHCHECK_URL)"

CURRENT_STEP="checking settings"
WORK_DIR=""

ping_healthcheck() { # $1 = "" (success) | "/start" | "/fail", $2 = message
  [[ -n "$HEALTHCHECK_URL" ]] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "${2:-}" "${HEALTHCHECK_URL%/}${1}" \
    || log "WARN: could not reach the healthcheck URL"
}

fail() { # stop with a clear message (also reported to the healthcheck)
  log "ERROR: $*"
  ping_healthcheck /fail "$*"
  exit 1
}

on_error() {
  local code=$?
  # With `set -E` the trap also fires inside $(...) subshells; report once,
  # from the main script only.
  (( BASH_SUBSHELL == 0 )) || exit "$code"
  log "ERROR: backup FAILED while $CURRENT_STEP (exit code $code)"
  ping_healthcheck /fail "backup failed while $CURRENT_STEP (exit code $code)"
  exit "$code"
}
trap on_error ERR

cleanup() { [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]] && rm -rf "$WORK_DIR"; return 0; }
trap cleanup EXIT

[[ -n "$DB_URL" ]]         || fail "no database URL: set DATABASE_URL (or BACKUP_DATABASE_URL) in $ENV_FILE"
[[ -n "$AGE_RECIPIENTS" ]] || fail "BACKUP_AGE_RECIPIENT is not set; backups are never stored unencrypted"
[[ -n "$REMOTE" ]]         || fail "BACKUP_RCLONE_REMOTE is not set; a backup that only lives on this server is lost together with it"
for n in "$LOCAL_KEEP_DAYS" "$REMOTE_DAILY_KEEP_DAYS" "$REMOTE_WEEKLY_KEEP_DAYS"; do
  [[ "$n" =~ ^[0-9]+$ ]] || fail "retention settings must be whole numbers of days (got '$n')"
done
for tool in pg_dump pg_restore psql age rclone; do
  command -v "$tool" > /dev/null 2>&1 || fail "'$tool' is not installed (see docs/backup-and-restore.md)"
done
if [[ -n "$HEALTHCHECK_URL" ]] && ! command -v curl > /dev/null 2>&1; then
  fail "'curl' is needed for BACKUP_HEALTHCHECK_URL"
fi

DB_URL="$(libpq_url "$DB_URL")"
read -r -a RECIPIENT_ARGS <<< "$AGE_RECIPIENTS"   # one or more age public keys, space separated
AGE_ARGS=()
for r in "${RECIPIENT_ARGS[@]}"; do
  [[ "$r" != AGE-SECRET-KEY-* ]] || fail "BACKUP_AGE_RECIPIENT holds a PRIVATE key. Put only the public key (age1...) on the server and remove the private one from it"
  [[ "$r" == age1* ]] || fail "BACKUP_AGE_RECIPIENT should be an age public key starting with 'age1' (got '${r:0:12}...')"
  AGE_ARGS+=(--recipient "$r")
done
((${#AGE_ARGS[@]})) || fail "BACKUP_AGE_RECIPIENT is empty; backups are never stored unencrypted"
REMOTE="${REMOTE%/}"

umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# Only one backup at a time (e.g. if a run hangs until the next cron fires).
exec 9> "$BACKUP_DIR/.backup.lock"
flock -n 9 || fail "another backup is still running (lock: $BACKUP_DIR/.backup.lock)"

STARTED_AT=$(date +%s)
ping_healthcheck /start
log "==> MBank backup starting"

# ------------------------------------------------------------------- dump --

CURRENT_STEP="checking the database connection"
server_version_num="$(psql "$DB_URL" -XAtqc 'SHOW server_version_num')"
server_major=$(( server_version_num / 10000 ))
client_major="$(pg_dump --version | grep -oE '[0-9]+\.[0-9]+' | head -n 1 | cut -d. -f1)"
# pg_dump refuses to dump a server that is newer than itself.
(( client_major >= server_major )) \
  || fail "pg_dump is version $client_major but the server is $server_major; install postgresql-client-$server_major"
log "    PostgreSQL server $server_major, pg_dump $client_major"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="mbank_${STAMP}.dump.age"
WORK_DIR="$(mktemp -d "$BACKUP_DIR/.work.XXXXXX")"

CURRENT_STEP="running pg_dump"
# Custom format (-Fc) is compressed and lets pg_restore pick what to restore.
# It reads one consistent snapshot and does not block normal reads/writes.
pg_dump --format=custom --compress=6 --dbname="$DB_URL" --file="$WORK_DIR/db.dump"

CURRENT_STEP="checking the dump"
pg_restore --list "$WORK_DIR/db.dump" > "$WORK_DIR/toc.txt"
table_count="$(grep -c ' TABLE DATA ' "$WORK_DIR/toc.txt" || true)"
(( table_count > 0 )) || fail "the dump contains no table data; is the database URL pointing at the right database?"
grep -q ' TABLE DATA .*_prisma_migrations' "$WORK_DIR/toc.txt" \
  || log "    WARN: no _prisma_migrations table in the dump; check this is the MBank database"
log "    dump OK: $table_count tables"

# ---------------------------------------------------------------- encrypt --

CURRENT_STEP="encrypting the dump"
age --encrypt "${AGE_ARGS[@]}" --output "$WORK_DIR/$NAME" "$WORK_DIR/db.dump"
rm -f "$WORK_DIR/db.dump"
mv "$WORK_DIR/$NAME" "$BACKUP_DIR/$NAME"
size="$(du -h "$BACKUP_DIR/$NAME" | cut -f1)"
log "    encrypted: $BACKUP_DIR/$NAME ($size)"

# ----------------------------------------------------------------- upload --

CURRENT_STEP="uploading to $REMOTE/daily"
rclone copyto "$BACKUP_DIR/$NAME" "$REMOTE/daily/$NAME"
log "    uploaded: $REMOTE/daily/$NAME"

if [[ "$(date -u +%u)" == 7 ]]; then   # Sunday: also keep a weekly copy
  CURRENT_STEP="uploading to $REMOTE/weekly"
  rclone copyto "$BACKUP_DIR/$NAME" "$REMOTE/weekly/$NAME"
  log "    uploaded: $REMOTE/weekly/$NAME"
fi

# -------------------------------------------------------------- retention --
# Old copies are only removed after today's backup is safely uploaded, and
# --min-age means the file we just uploaded can never be deleted here.

CURRENT_STEP="removing old local backups"
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'mbank_*.dump.age' -mtime +"$LOCAL_KEEP_DAYS" -print -delete \
  | sed 's/^/    deleted local: /'

prune_remote() { # $1 = folder, $2 = keep days
  # Skip if the folder does not exist yet (e.g. weekly/ before the first Sunday).
  rclone lsf --max-depth 1 "$REMOTE/$1" > /dev/null 2>&1 || return 0
  rclone delete --min-age "${2}d" --include 'mbank_*.dump.age' "$REMOTE/$1"
}
CURRENT_STEP="removing old remote backups"
prune_remote daily "$REMOTE_DAILY_KEEP_DAYS"
prune_remote weekly "$REMOTE_WEEKLY_KEEP_DAYS"

took=$(( $(date +%s) - STARTED_AT ))
log "==> Backup finished in ${took}s: $NAME ($size, $table_count tables)"
ping_healthcheck "" "OK $NAME ($size, $table_count tables, ${took}s)"
