# shellcheck shell=bash
# Shared helpers for scripts/backup.sh and scripts/restore.sh.
# This file is sourced, not run on its own.

log() { printf '%s  %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

# Read one KEY from the .env file ($ENV_FILE) without `source`-ing it.
# Sourcing would run the file as shell code and breaks on values with spaces
# or `$` in them. A variable already set in the environment wins over the file.
#   env_get KEY [default]
env_get() {
  local key="$1" default="${2-}" value=""
  if [[ -n "${!key-}" ]]; then
    printf '%s' "${!key}"
    return
  fi
  if [[ -n "${ENV_FILE-}" && -f "$ENV_FILE" ]]; then
    value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true)"
    value="${value%$'\r'}"                                   # file saved with Windows line endings
    value="${value#"${value%%[![:space:]]*}"}"               # trim leading spaces
    if [[ "$value" =~ ^\"(.*)\"[[:space:]]*(#.*)?$ || "$value" =~ ^\'(.*)\'[[:space:]]*(#.*)?$ ]]; then
      value="${BASH_REMATCH[1]}"                             # quoted value
    else
      value="${value%%[[:space:]]#*}"                        # unquoted: drop " # comment"
      value="${value%"${value##*[![:space:]]}"}"             # trim trailing spaces
    fi
  fi
  printf '%s' "${value:-$default}"
}

# Prisma accepts extra query params (schema, connection_limit, pgbouncer, ...)
# that libpq tools like pg_dump and psql reject with "invalid URI query
# parameter". Drop those and keep the rest (sslmode etc.).
libpq_url() {
  local url="$1" base query param
  local -a params=() kept=()
  [[ "$url" == *\?* ]] || { printf '%s' "$url"; return; }
  base="${url%%\?*}"
  query="${url#*\?}"
  IFS='&' read -r -a params <<< "$query"
  for param in "${params[@]}"; do
    case "${param%%=*}" in
      schema|connection_limit|pool_timeout|pgbouncer|socket_timeout|statement_cache_size) ;;
      *) kept+=("$param") ;;
    esac
  done
  if ((${#kept[@]})); then
    (IFS='&'; printf '%s?%s' "$base" "${kept[*]}")
  else
    printf '%s' "$base"
  fi
}

# Show a database URL in logs without its password.
redact_url() { printf '%s' "$1" | sed -E 's#(://[^:/@]+):[^@]*@#\1:****@#'; }
