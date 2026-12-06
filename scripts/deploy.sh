#!/usr/bin/env bash
# Server-side build & restart. Called by .github/workflows/deploy.yml after it
# rsyncs the repo to /var/www/brewhub/prod (push to main, or "Run workflow").
#
# Expects a server-only .env with an absolute DATABASE_URL outside the repo, e.g.
#   DATABASE_URL="file:/home/deployer/brewhub-data/brewhub.db"
set -euo pipefail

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
  sqlite3 "$DB_FILE" ".backup '$BACKUP_DIR/predeploy-$(date +%Y%m%d-%H%M%S).db'"
  ls -1t "$BACKUP_DIR"/predeploy-*.db | tail -n +11 | xargs -r rm --   # keep last 10
fi

# One build at a time on the whole 4 GB VPS (shared lock with the other apps'
# deploys); capped heap and lowest priority so it can't starve the apps.
exec 9>/var/lock/deltalevels-build.lock
flock -w 1200 9

echo "→ Install & build"
nice -n 19 npm ci --no-audit --no-fund
npx prisma generate
npx prisma db push --skip-generate
NODE_OPTIONS=--max-old-space-size=1536 nice -n 19 npm run build

echo "→ Sync wiki"
set +e
node scripts/sync-wiki.mjs
WIKI_STATUS=$?
set -e
[ "$WIKI_STATUS" -gt 2 ] && { echo "wiki sync failed"; exit "$WIKI_STATUS"; }

echo "→ Restart"
# delete + start (not reload): reload keeps the old process definition,
# so changes to ecosystem.config.js would never apply
pm2 delete brewhub || true
pm2 start ecosystem.config.js
pm2 save

[ "$WIKI_STATUS" -eq 2 ] && echo "⚠ Wiki has app edits/conflicts — run \`npm run wiki:pull:prod\` locally."
echo "✓ Deployed"
