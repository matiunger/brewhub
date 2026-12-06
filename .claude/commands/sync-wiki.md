Sync the `wiki/` folder markdown files (including subfolders) with the BrewHub wiki database.

The logic lives in `scripts/sync-wiki.mjs` (also run by `scripts/deploy.sh` on the server). Don't re-implement it.

## Rules (implemented by the script)

- **Files are the source of truth.** Slug = path under `wiki/` without `.md`; folder = slug before the last `/`; title = first `# ` line.
- Each page stores `synced_hash` (sha256 of content at last sync). If the DB content no longer matches it, the page was **edited in the app** (UI or MCP) and the script will NOT overwrite it.

## Steps

1. Run `npm run wiki:sync -- --dry-run` and show the user the summary.
2. If it reports **Edited in app**, **CONFLICT** or **Only in DB**, explain each and ask (AskUserQuestion) what to do:
   - Bring app edits into files: `npm run wiki:pull` (local DB) → show `git diff wiki/` → for conflicts, merge both versions by hand in the file.
   - Let files win: `npm run wiki:sync -- --force`.
   - Delete DB pages whose file was removed: `npm run wiki:sync -- --prune` (only deletes pages not edited in the app).
3. Run `npm run wiki:sync` and print the summary.

For production: edits go through git (`commit` → `push` to `main`; the deploy syncs the wiki on the server — ask the user before pushing). App edits made in prod are pulled with `npm run wiki:pull:prod`.
