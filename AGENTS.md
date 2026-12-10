# BrewHub — Agent Guide

BrewHub is a single-user homebrewing recipe & batch management app. Full-stack Next.js 16 with bleeding-edge React patterns.

## Tech Stack
- **Framework:** Next.js 16.1.6 (App Router)
- **Runtime:** React 19.2.3, TypeScript 5 (strict)
- **Styling:** Tailwind CSS v4, PostCSS, shadcn/ui (New York style, neutral base)
- **Database:** SQLite via Prisma 5.22.0 (`prisma/dev.db`)
- **Icons:** Lucide React
- **Fonts:** Geist Sans & Geist Mono (`next/font`)

## Commands
```bash
npm run dev      # Dev server on :3000
npm run build    # Production build
npm run start    # Start production server
npm run lint     # ESLint (flat config)
```

## Architecture Patterns

### 1. Server Components by Default
Pages are async Server Components that query Prisma directly.
```tsx
export default async function Page() {
  const data = await prisma.grain.findMany();
  return <Table data={data} />;
}
```

### 2. Two Mutation Patterns
- **Batches/Wiki:** Inline Server Actions in `page.tsx` with `"use server"`. Passed to client components via `.bind()`.
- **Inventory:** REST API routes (`src/app/api/*/route.ts`) + client `fetch()` in `"use client"` table components.

### 3. Prisma Singleton
Always import from `@/lib/db`. Do not instantiate `new PrismaClient()` elsewhere.
```ts
import { prisma } from "@/lib/db";
```

## Data Model (Prisma)
13 models in `prisma/schema.prisma`:
- **Inventory masters:** `Equipment`, `Grain`, `Hop`, `Yeast`, `WaterProfile`, `Keg`
- **Batch aggregate:** `Batch` → `BatchGrain`, `BatchHop`, `BatchYeast`, `MashStep`
- **Knowledge:** `WikiPage`
- Column names use `snake_case` via `@map`. Model names are PascalCase.

## File Organization
```
src/
  app/               # Next.js App Router
    api/             # REST API routes
    batches/[id]/    # Batch detail (Server Actions)
    inventory/*/     # Inventory pages (Server Component + client table)
    wiki/            # Wiki reader & editor
    tools/           # Brewing utilities (pot/keg volume, bubble counter); replaced the old brew-apps site
  components/
    ui/              # shadcn/ui primitives (Button, Dialog, Table, etc.)
    inventory/       # Inventory table components (client)
    wiki/            # Wiki components
    tools/           # Tool UIs (client) + shared bits, sidebar list in tool-items.ts
  lib/
    db.ts            # Prisma singleton
    utils.ts         # cn() = clsx + tailwind-merge
    calculations.ts  # Brewing math (OG, FG, IBU, SRM, ABV)
    beerjson.ts      # BeerJSON 1.0 import/export with unit conversions
```

## Styling & UI Rules
- Use **Tailwind utility classes only**. No CSS Modules.
- Merge conditional classes with `cn()` from `@/lib/utils`.
- shadcn/ui primitives live in `src/components/ui/`. Add new ones with `npx shadcn add <component>`.
- Theme uses CSS variables in `globals.css` with `oklch` color values.
- Inventory sections are color-coded: Grains (orange), Hops (green), Cultures (purple), Water (blue), Kegs (amber), Equipment (gray).

## Path Aliases
```
@/* → ./src/*
```
Used everywhere. Never use relative paths like `../../../components/ui/button`.

## Key Conventions
- **No app-level auth.** No user model or sessions. In production, Cloudflare Access does login and `src/proxy.ts` verifies the Access JWT on every request (fails closed if `CF_ACCESS_*` env is missing in production). See `deploy/SETUP.md`.
- **No tests.** No Jest/Vitest/Playwright configured yet.
- **Strict TypeScript.** `strict: true`, `isolatedModules: true`.
- **BeerJSON 1.0 compliance.** Full import/export mapping in `lib/beerjson.ts`.
- **Wiki pages** use `react-markdown` + `remark-gfm` for rendering.
- FormData Server Actions parse fields manually (`formData.get("name") as string`).

## Environment
`.env` sets `DATABASE_URL="file:./dev.db"`. `prisma/dev.db` is a local dev copy and is **not in git** (gitignored).
On a fresh clone, get it from prod (command under "Data" below) or create an empty one with `npx prisma db push`.
Production uses its own `.env` with an absolute path outside the repo.

## Production & Workflow
BrewHub is live at **https://brewhub.poinglabs.com**, private to the owner. Full setup: `deploy/SETUP.md`.

### Stack
- Cloudflare (proxied DNS) → **Cloudflare Access** login (app `BrewHub`, policy "Only me") → nginx on the VPS (`ssh mungervps`, user `deployer`) → `next start` on `127.0.0.1:3004` (pm2 `brewhub`, `ecosystem.config.js`).
- `src/proxy.ts` verifies the Access JWT on every request (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `CF_ACCESS_EMAILS` in the server `.env`). nginx only accepts Cloudflare IPs (`snippets/cloudflare-only.conf`).
- A second Access app `BrewHub ACME` bypasses `/.well-known/acme-challenge/*` so certbot renewals work. Don't remove it.
- Prod DB: `/home/deployer/brewhub-data/brewhub.db`. Code: `/var/www/brewhub/prod` (rsynced, not a git clone).

### Data: production is the source of truth
- Batches and inventory are edited in prod (phone/browser). Local `prisma/dev.db` is only a dev copy and goes stale; it is never deployed (excluded from rsync).
- Fresh local copy of prod: `ssh mungervps 'sqlite3 ~/brewhub-data/brewhub.db ".backup /tmp/brewhub.db"' && scp mungervps:/tmp/brewhub.db prisma/dev.db`.
- Backups: every deploy writes `~/backups/brewhub/predeploy-*.db` (last 10).

### Deploy
- **Pushing to `main` deploys** → `.github/workflows/deploy.yml` (Tailscale + rsync) → `scripts/deploy.sh` on the server: DB backup, `npm ci`, `prisma db push`, build (shared build lock with the other apps), wiki sync, pm2 restart.
- Agents: **never push to `main` without the user's OK**, since a push is a production deploy. Don't change anything on the VPS without explicit approval.
- Schema changes must be additive (new nullable/defaulted columns). `prisma db push` without `--accept-data-loss` aborts the deploy on destructive changes, before the restart.
- GitHub secrets: `SERVER_IP` (VPS Tailscale IP), `SERVER_USER`, `SSH_PRIVATE_KEY`, `TAILSCALE_OAUTH_CLIENT_ID/SECRET` (one Tailscale OAuth client shared by all the owner's deploy repos).

### Wiki: git is the source of truth
- Edit `wiki/**/*.md` locally (with Claude, `/sync-wiki`, `pdf-to-wiki`) → commit → push → the deploy syncs files into the prod DB.
- `npm run wiki:sync` (`scripts/sync-wiki.mjs`, flags `--dry-run`, `--force`, `--prune`) upserts files into `WikiPage`.
- `WikiPage.syncedHash` = sha256 of content at last sync. Content ≠ hash → edited in the app (UI/MCP); sync won't overwrite it (exit 2) unless `--force`.
- Edits made in the prod app: `npm run wiki:pull:prod` → review `git diff wiki/` → commit → push. (`npm run wiki:pull` does the same for the local DB.)
- Deleting a page in the app doesn't stick: the next deploy recreates it from the file. Delete the file and run sync with `--prune` instead.
- Wiki images are served from `wiki/` on disk (`api/wiki-images`), so they ship with the code.

## Adding a New Feature
1. Update `prisma/schema.prisma` if data model changes, then run `npx prisma generate`.
2. For CRUD: prefer Server Actions for batch-related features, REST API for inventory masters.
3. Use shadcn/ui primitives for UI. Keep client components minimal.
4. Import Prisma client only from `@/lib/db`.
5. Use `cn()` for all conditional class merging.
