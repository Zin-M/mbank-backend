#!/usr/bin/env bash
#
# Restore an MBank backup (made by scripts/backup.sh) into a PostgreSQL database.
#
# Usage:
#   scripts/restore.sh [--clean] [-i KEY_FILE] <backup> <target-database-url>
#
#   <backup>   a local .dump.age file, or an rclone path such as
#              offsite:mbank-backups/daily/mbank_20261019T203001Z.dump.age
#   -i FILE    age private key (or set AGE_IDENTITY_FILE)
#   --clean    allow restoring over a database that already has tables
#              (drops and recreates them; asks you to type the db name first)
#
# Restore test (do this once after setup, then about once a month):
#   createdb mbank_restore_test
#   scripts/restore.sh -i ~/mbank-backup.key \
#     offsite:mbank-backups/daily/mbank_20261019T203001Z.dump.age \
#     postgresql://user:pass@localhost:5432/mbank_restore_test
#
# The private key should NOT live on the production server, so normally you
# run this on your own machine. The decrypted dump only exists in a temp
# folder while this script runs and is deleted afterwards.
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/backup-common.sh source-path=SCRIPTDIR
source "$SCRIPT_DIR/lib/backup-common.sh"

usage() { sed -n '5,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
die() { log "ERROR: $*"; exit 1; }

CLEAN=false
IDENTITY="${AGE_IDENTITY_FILE-}"
args=()
while (($#)); do
  case "$1" in
    --clean) CLEAN=true ;;
    -i|--identity) shift; IDENTITY="${1-}" ;;
    -h|--help) usage 0 ;;
    -*) log "unknown option: $1"; usage 1 ;;
    *) args+=("$1") ;;
  esac
  shift
done
((${#args[@]} == 2)) || usage 1
SOURCE="${args[0]}"
TARGET="$(libpq_url "${args[1]}")"

[[ -n "$IDENTITY" ]] || die "no private key: pass -i FILE or set AGE_IDENTITY_FILE"
[[ -f "$IDENTITY" ]] || die "private key file not found: $IDENTITY"
for tool in age pg_restore psql; do
  command -v "$tool" > /dev/null 2>&1 || die "'$tool' is not installed"
done

WORK_DIR=""
cleanup() { [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]] && rm -rf "$WORK_DIR"; return 0; }
trap cleanup EXIT
STEP="checking the target database"
on_error() {
  local code=$?
  (( BASH_SUBSHELL == 0 )) || exit "$code"   # report once, not from $(...) subshells too
  log "ERROR: restore FAILED while $STEP (exit code $code)"
  case "$STEP" in
    restoring*)
      log "       pg_restore ran in one transaction, so nothing from this run was kept."
      [[ -z "${skipped-}" ]] || log "       note: these extensions were skipped: $skipped. If the error mentions one of them, the schema depends on it."
      ;;
    checking*|downloading*|decrypting*) log "       the target database was not changed." ;;
  esac
  exit "$code"
}
trap on_error ERR

# ------------------------------------------------------- check the target --

log "==> Target: $(redact_url "$TARGET")"
db_name="$(psql "$TARGET" -XAtqc 'SELECT current_database()')"
existing_tables="$(psql "$TARGET" -XAtqc \
  "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')")"

if (( existing_tables > 0 )); then
  if [[ "$CLEAN" != true ]]; then
    die "database '$db_name' already has $existing_tables tables. Restore into a new, empty database
       (createdb ...), or pass --clean if you really want to replace what is there."
  fi
  log "    WARNING: '$db_name' has $existing_tables tables. --clean will DROP and replace them."
  if [[ "${RESTORE_CONFIRM-}" != "$db_name" ]]; then
    { true < /dev/tty; } 2> /dev/null || die "no terminal to confirm; set RESTORE_CONFIRM=$db_name to confirm"
    printf "Type the database name '%s' to continue: " "$db_name" > /dev/tty
    read -r answer < /dev/tty
    [[ "$answer" == "$db_name" ]] || die "confirmation did not match, nothing was changed"
  fi
fi

# --------------------------------------------------- get + decrypt backup --

WORK_DIR="$(mktemp -d)"
chmod 700 "$WORK_DIR"
umask 077

if [[ -f "$SOURCE" ]]; then
  encrypted="$SOURCE"
else
  command -v rclone > /dev/null 2>&1 || die "'$SOURCE' is not a local file and rclone is not installed"
  STEP="downloading $SOURCE"
  log "    downloading $SOURCE"
  encrypted="$WORK_DIR/$(basename "$SOURCE")"
  rclone copyto "$SOURCE" "$encrypted"
fi

STEP="decrypting the backup"
log "    decrypting $(basename "$encrypted")"
age --decrypt --identity "$IDENTITY" --output "$WORK_DIR/db.dump" "$encrypted"
pg_restore --list "$WORK_DIR/db.dump" > "$WORK_DIR/toc.list"

# ------------------------------------------- skip provider-only extensions --
# Managed hosts add their own extensions to the database (Prisma Postgres adds
# `prisma_postgres`; Supabase and Neon have others). They only exist on that
# provider, so CREATE EXTENSION fails on any other PostgreSQL server, which is
# exactly where you restore after a disaster. Comment out (";") every
# extension, and its COMMENT, that the target server cannot install.
# TOC lines look like:   "5; 3079 16386 EXTENSION - pgcrypto "
#                        "4321; 0 0 COMMENT - EXTENSION pgcrypto "

STEP="checking which extensions the target server has"
psql "$TARGET" -XAtqc 'SELECT name FROM pg_available_extensions' > "$WORK_DIR/available.txt"
awk -v availfile="$WORK_DIR/available.txt" -v skipfile="$WORK_DIR/skipped.txt" '
  BEGIN { while ((getline n < availfile) > 0) ok[n] = 1 }
  {
    name = ""
    if ($0 ~ /^[0-9]+; [0-9]+ [0-9]+ EXTENSION - /)              name = $6
    else if ($0 ~ /^[0-9]+; [0-9]+ [0-9]+ COMMENT - EXTENSION /) name = $7
    if (name != "" && !(name in ok)) { print name > skipfile; print ";" $0; next }
    print
  }' "$WORK_DIR/toc.list" > "$WORK_DIR/restore.list"

skipped=""
if [[ -s "$WORK_DIR/skipped.txt" ]]; then
  skipped="$(sort -u "$WORK_DIR/skipped.txt" | paste -sd ' ' -)"
  log "    skipping extension(s) not available on this server: $skipped"
  log "    (provider-only extensions, e.g. prisma_postgres from Prisma Postgres; MBank's tables do not need them)"
fi

# ---------------------------------------------------------------- restore --

restore_args=(--no-owner --no-privileges --exit-on-error --single-transaction)
[[ "$CLEAN" == true ]] && restore_args+=(--clean --if-exists)

STEP="restoring into '$db_name'"
log "    restoring into '$db_name' (all or nothing, in one transaction)"
pg_restore "${restore_args[@]}" --use-list="$WORK_DIR/restore.list" --dbname="$TARGET" "$WORK_DIR/db.dump"

# ----------------------------------------------------------------- verify --

STEP="counting rows (the restore itself already succeeded)"
log "==> Restore finished. Row counts in '$db_name':"
count_sql="$(psql "$TARGET" -XAtq <<'SQL'
SELECT string_agg(
         format('SELECT %L AS "table", count(*) AS "rows" FROM %I.%I',
                schemaname || '.' || tablename, schemaname, tablename),
         E'\nUNION ALL ')
FROM pg_tables
WHERE schemaname NOT IN ('pg_catalog', 'information_schema');
SQL
)"
psql "$TARGET" -X -P pager=off -c "$count_sql ORDER BY 1"

if [[ "$(psql "$TARGET" -XAtqc "SELECT to_regclass('public._prisma_migrations') IS NOT NULL")" == t ]]; then
  last_migration="$(psql "$TARGET" -XAtqc \
    "SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1")"
  log "    latest Prisma migration: ${last_migration:-none}"
fi
log "    compare these numbers with production before trusting this backup."
