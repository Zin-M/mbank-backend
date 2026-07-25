#!/usr/bin/env bash
#
# Server-side deploy for mbank-backend.
#
# Invoked over SSH by .github/workflows/ci-cd.yml *after* the working tree has
# already been reset to the target commit, so this script is never rewritten
# underneath bash while it runs.
#
# Assumes on the server:
#   - a .env file in the deploy directory (gitignored, so `git reset --hard`
#     leaves it alone)
#   - pm2 installed globally, with Postgres and Redis reachable
set -euo pipefail

APP_NAME="${APP_NAME:-mbank-backend}"

# A non-interactive SSH session never sources ~/.bashrc (it early-exits before
# reaching the nvm block), so node/npm/pm2 are absent from PATH even though an
# interactive login finds them fine. Load the version manager explicitly.
load_node() {
  # nvm's own scripts reference unset variables, so relax `-u` while sourcing.
  set +u
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    . "$NVM_DIR/nvm.sh"
    nvm use --silent default > /dev/null 2>&1 || true
  elif command -v fnm > /dev/null 2>&1; then
    eval "$(fnm env)"
  fi
  set -u
}

load_node

if ! command -v npm > /dev/null 2>&1; then
  echo "ERROR: npm is not on PATH after loading the Node environment." >&2
  echo "  PATH=$PATH" >&2
  echo "  Set NVM_DIR if nvm lives outside \$HOME/.nvm, or install Node system-wide." >&2
  exit 1
fi

echo "==> Using $(command -v node) $(node -v), npm $(npm -v)"

echo "==> Installing dependencies"
# --include=dev: typescript and the prisma CLI are devDependencies and are
# required to build. A server-wide NODE_ENV=production would skip them.
npm ci --include=dev

echo "==> Applying database migrations"
npx prisma migrate deploy

echo "==> Building"
npm run build

echo "==> Reloading $APP_NAME"
if pm2 describe "$APP_NAME" > /dev/null 2>&1; then
  pm2 reload "$APP_NAME" --update-env
else
  pm2 start dist/index.js --name "$APP_NAME"
fi

# Persist the process list so the app comes back after a server reboot.
pm2 save

echo "==> Deployed $(git rev-parse --short HEAD)"
