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
  components/
    ui/              # shadcn/ui primitives (Button, Dialog, Table, etc.)
    inventory/       # Inventory table components (client)
    wiki/            # Wiki components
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
`.env` sets `DATABASE_URL="file:./dev.db"`. The SQLite DB is committed (`prisma/dev.db`) for local dev only.
Production uses its own `.env` with an absolute path outside the repo (never the committed `dev.db`).

## Wiki & Deploy
- `wiki/**/*.md` in git is the source of truth. `npm run wiki:sync` (`scripts/sync-wiki.mjs`) upserts files into `WikiPage`.
- `WikiPage.syncedHash` = sha256 of content at last sync. Content ≠ hash → page was edited in the app (UI/MCP); sync won't overwrite it (exit 2) unless `--force`.
- `npm run wiki:pull` / `wiki:pull:prod` writes app-edited pages back to `wiki/` for review + commit.
- Deploy = push to `main` → `.github/workflows/deploy.yml` (Tailscale + rsync to `/var/www/brewhub/prod`) → `scripts/deploy.sh` on the server (DB backup, build, `prisma db push`, wiki sync, pm2 via `ecosystem.config.js`).

## Adding a New Feature
1. Update `prisma/schema.prisma` if data model changes, then run `npx prisma generate`.
2. For CRUD: prefer Server Actions for batch-related features, REST API for inventory masters.
3. Use shadcn/ui primitives for UI. Keep client components minimal.
4. Import Prisma client only from `@/lib/db`.
5. Use `cn()` for all conditional class merging.
