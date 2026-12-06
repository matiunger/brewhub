// Bring wiki pages edited/created in the app (UI or MCP) back into wiki/*.md.
// A page is "app-edited" when its content no longer matches synced_hash.
//
//   node scripts/wiki-pull.mjs          read local DB, write files
//   node scripts/wiki-pull.mjs --dump   print app-edited pages as JSON (run on the server)
//   node scripts/wiki-pull.mjs --write  read that JSON from stdin, write files
//
// Prod: npm run wiki:pull:prod  (= ssh … --dump | node scripts/wiki-pull.mjs --write)
// Then review `git diff wiki/`, commit, deploy; the next sync marks them in sync.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileFor, isDirty, ROOT } from "./wiki-lib.mjs";

const mode = process.argv[2];

async function dirtyPages() {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  const pages = await prisma.wikiPage.findMany({ select: { slug: true, content: true, syncedHash: true } });
  await prisma.$disconnect();
  return pages.filter(isDirty).map(({ slug, content }) => ({ slug, content }));
}

function write(pages) {
  if (!pages.length) return console.log("No app-edited wiki pages.");
  for (const { slug, content } of pages) {
    const file = fileFor(slug);
    const existed = existsSync(file);
    if (existed && readFileSync(file, "utf8") === content) {
      console.log(`  same      ${slug}`);
      continue;
    }
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
    console.log(`  ${existed ? "updated" : "created"}   ${path.relative(ROOT, file)}`);
  }
  console.log("\nReview with `git diff wiki/`, then commit and deploy.");
}

if (mode === "--dump") {
  process.stdout.write(JSON.stringify(await dirtyPages()));
} else if (mode === "--write") {
  write(JSON.parse(readFileSync(0, "utf8") || "[]"));
} else {
  write(await dirtyPages());
}
