// Sync wiki/**/*.md → WikiPage table. Files (git) are the source of truth,
// but pages edited in the app since the last sync are never overwritten silently.
//
//   node scripts/sync-wiki.mjs            apply
//   node scripts/sync-wiki.mjs --dry-run  only report
//   node scripts/sync-wiki.mjs --force    file always wins (overwrites app edits)
//   node scripts/sync-wiki.mjs --prune    delete DB pages whose file was removed
//                                         (only if not edited in the app)
//
// Exit code: 0 ok, 2 when there are conflicts / app edits to pull (nothing lost).
import { PrismaClient } from "@prisma/client";
import { folderOf, isDirty, readWikiFiles, sha, titleOf } from "./wiki-lib.mjs";

const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry-run");
const FORCE = args.has("--force");
const PRUNE = args.has("--prune");

const prisma = new PrismaClient();
const files = readWikiFiles();
const pages = new Map((await prisma.wikiPage.findMany()).map((p) => [p.slug, p]));

const r = { created: [], updated: [], rehashed: [], appEdited: [], conflicts: [], deleted: [], dbOnly: [] };
const writes = [];

for (const [slug, content] of files) {
  const hash = sha(content);
  const data = { folder: folderOf(slug), title: titleOf(content, slug), content, syncedHash: hash };
  const page = pages.get(slug);

  if (!page) {
    r.created.push(slug);
    writes.push(prisma.wikiPage.create({ data: { slug, ...data } }));
  } else if (page.content === content) {
    if (page.syncedHash !== hash) {
      r.rehashed.push(slug); // e.g. app edit that was pulled to git and deployed
      writes.push(prisma.wikiPage.update({ where: { slug }, data: { syncedHash: hash } }));
    }
  } else if (FORCE || page.syncedHash === null || !isDirty(page)) {
    // null = never synced with hashes (legacy rows): keep old "file wins" behavior
    r.updated.push(slug);
    writes.push(prisma.wikiPage.update({ where: { slug }, data }));
  } else if (page.syncedHash === hash) {
    r.appEdited.push(slug); // file unchanged, DB edited in app → keep DB, pull it
  } else {
    r.conflicts.push(slug); // both changed
  }
}

for (const [slug, page] of pages) {
  if (files.has(slug)) continue;
  if (PRUNE && page.syncedHash !== null && !isDirty(page)) {
    r.deleted.push(slug);
    writes.push(prisma.wikiPage.delete({ where: { slug } }));
  } else {
    r.dbOnly.push(slug);
  }
}

if (!DRY && writes.length) await prisma.$transaction(writes);
await prisma.$disconnect();

const line = (label, list) => console.log(`  ${label.padEnd(30)} ${list.length ? list.join(", ") : "none"}`);
console.log(`Wiki sync${DRY ? " (dry run)" : ""}: ${files.size} files, ${pages.size} pages in DB`);
line("Created:", r.created);
line("Updated:", r.updated);
if (r.rehashed.length) console.log(`  ${"Marked in sync:".padEnd(30)} ${r.rehashed.length} pages`);
line("Deleted:", r.deleted);
line("Edited in app (kept DB):", r.appEdited);
line("CONFLICT (both changed, kept DB):", r.conflicts);
line("Only in DB (no file):", r.dbOnly);

if (r.appEdited.length || r.conflicts.length || r.dbOnly.length) {
  console.log("\n→ Run `npm run wiki:pull` (local DB) or `npm run wiki:pull:prod` to bring app edits into wiki/,");
  console.log("  review the diff, commit, and sync again. Use --force to let files win, --prune to delete removed files.");
  process.exit(2);
}
