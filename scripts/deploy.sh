#!/usr/bin/env bash
# Deploy BrewHub on the server. Run from the server checkout:
#   ./scripts/deploy.sh
# or from your machine:
#   npm run deploy
#
# Expects a server-only .env with an absolute DATABASE_URL outside the repo, e.g.
#   DATABASE_URL="file:/home/deployer/brewhub-data/brewhub.db"
set -euo pipefail

APP_NAME="${APP_NAME:-brewhub}"
PORT="${PORT:-3004}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/brewhub}"

cd "$(dirname "$0")/.."

DB_URL=$(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '"')
DB_FILE="${DB_URL#file:}"
case "$DB_FILE" in
  /*) ;;
  *) echo "DATABASE_URL must be an absolute path outside the repo (got $DB_URL)"; exit 1 ;;
esac

echo "→ Backup DB"
mkdir -p "$BACKUP_DIR"
if [ -f "$DB_FILE" ]; then
  STAMP=$(date +%Y%m%d-%H%M%S)
  if command -v sqlite3 >/dev/null; then
    sqlite3 "$DB_FILE" ".backup '$BACKUP_DIR/predeploy-$STAMP.db'"
  else
    cp "$DB_FILE" "$BACKUP_DIR/predeploy-$STAMP.db"
  fi
  ls -1t "$BACKUP_DIR"/predeploy-*.db | tail -n +11 | xargs -r rm --   # keep last 10
fi

echo "→ Pull"
git pull --ff-only

echo "→ Install & build"
npm ci
npx prisma generate
npx prisma db push --skip-generate
npm run build

echo "→ Sync wiki"
set +e
node scripts/sync-wiki.mjs
WIKI_STATUS=$?
set -e
[ "$WIKI_STATUS" -gt 2 ] && { echo "wiki sync failed"; exit "$WIKI_STATUS"; }

echo "→ Restart"
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  pm2 reload "$APP_NAME" --update-env
else
  pm2 start npm --name "$APP_NAME" -- start -- -H 127.0.0.1 -p "$PORT"
fi
pm2 save

[ "$WIKI_STATUS" -eq 2 ] && echo "⚠ Wiki has app edits/conflicts — run \`npm run wiki:pull:prod\` locally."
echo "✓ Deployed"
