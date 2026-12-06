// Shared helpers for scripts/sync-wiki.mjs and scripts/wiki-pull.mjs.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const WIKI_DIR = path.join(ROOT, "wiki");

export const sha = (s) => createHash("sha256").update(s, "utf8").digest("hex");

/** Title = first `# ` line, fallback = last slug segment. */
export function titleOf(content, slug) {
  const m = content.match(/^# (.+)$/m);
  return m ? m[1].trim() : slug.split("/").pop();
}

export function folderOf(slug) {
  const i = slug.lastIndexOf("/");
  return i === -1 ? "" : slug.slice(0, i);
}

/** True when the DB copy changed after the last sync (edited in the app, or created there). */
export const isDirty = (page) => page.syncedHash !== sha(page.content);

/** All wiki/**\/*.md files → Map<slug, content>. */
export function readWikiFiles() {
  const out = new Map();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".md")) {
        const slug = path.relative(WIKI_DIR, full).split(path.sep).join("/").slice(0, -3);
        out.set(slug, readFileSync(full, "utf8"));
      }
    }
  };
  walk(WIKI_DIR);
  return out;
}

export const fileFor = (slug) => path.join(WIKI_DIR, ...slug.split("/")) + ".md";
