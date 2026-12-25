# Contributing

Quick reference for outside contributors and freelancers picking up
work on this repo. The full stack rules live in [`CLAUDE.md`](CLAUDE.md);
the architecture / module-isolation rules live in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and `eslint.config.mjs`. Read
them before opening a PR.

## One-time setup

```bash
nvm use                # pins Node 24 from .nvmrc
corepack enable        # uses the pnpm version pinned in package.json
pnpm install
cp .env.example .env.local && fill in Supabase keys
pnpm dev
```

## Daily loop

```bash
pnpm dev                 # localhost:3000 (Turbopack)
pnpm verify              # lint → typecheck → format:check → knip → tests → audit — run before every PR
pnpm verify:offline      # same without the network-dependent audit
pnpm format              # auto-format with Prettier
```

`pnpm verify` runs `scripts/verify.mjs`, which checks the environment first
(missing `node_modules` fails with an explicit message) and stops at the first
failing step. The rules behind it — and the definition of done — are in
[`docs/VERIFICATION.md`](docs/VERIFICATION.md).

Pre-commit hook (Husky + lint-staged) runs `eslint --fix` and Prettier
on staged files automatically.

## Pull request expectations

- One logical change per PR. If your branch touches more than one
  feature module, split it (see `docs/ARCHITECTURE.md` and `eslint.config.mjs`).
- All six required checks must pass: `quality` (runs `pnpm verify:offline`),
  `dependency-audit`, `secrets-scan`, `build`, `database`, and `Analyze (javascript-typescript)`.
- Conventional Commits in commit messages (`feat:`, `fix:`, `chore:`,
  `refactor:`, `docs:`, `test:`).
- New tables: include the migration **and** RLS policies in the same
  file (see [`supabase/migrations/0001_init_profiles.sql`](supabase/migrations/0001_init_profiles.sql)).
- New env vars: add to `src/lib/env.ts` schema **and** `.env.example`
  in the same commit.
- New routes: add to `routes` in `src/config/routes.ts`; mark `public`
  and `sitemap` when the page should be indexed, and update
  `src/config/routes.test.ts`.
- Schema changes: add a migration, RLS/policies in the same file, extend
  `tests/db/sellers.sql` (or a file included from it), update
  `src/types/database.ts`, and run the SQL checks described in
  `docs/VERIFICATION.md`.

## Forbidden in this repo

- `any` (use `unknown` and narrow)
- `process.env.X` direct access (go through `getServerEnv()` /
  `getClientEnv()`; ESLint will block you)
- New `middleware.ts` (use `src/proxy.ts` — Next 16 convention)
- Default exports outside `app/`, `proxy.ts`, and error boundaries
- Tables without RLS policies in the same migration

## Reporting issues

Use the templates under `.github/ISSUE_TEMPLATE/`. Always include:
the version of `next`, the reproduction steps, and the relevant log
lines (`logger` outputs JSON — paste raw).
