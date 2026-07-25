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
