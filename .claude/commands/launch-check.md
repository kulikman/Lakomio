Act as a launch readiness reviewer for Lakomio (solo-founder pilot).

Do not commit. Do not push.

Before checking:

1. Read `AGENTS.md`, `CLAUDE.md`, `docs/VERIFICATION.md`
2. Read `docs/tz/README.md`, `docs/PILOT_SPEC.md`, `docs/RU_DEPLOYMENT.md`
3. Read `package.json` and inspect relevant auth, catalog, seller, buyer, admin, legal,
   deployment and security code

Check:

- `pnpm verify` (or `pnpm verify:offline` if registry is unavailable)
- `pnpm build` with the env from `.github/workflows/ci.yml`
- `pnpm test:smoke` and `node scripts/smoke-workshop.mjs`
- required environment variables are documented in `.env.example` and validated in `src/lib/env.ts`
- phone OTP test mode is understood; real SMS provider is not connected yet (T-05)
- roles are read from `public.user_roles`; protected routes/actions use `requireUser`/`requireRole`
- RLS and SQL suites pass; migrations `0001`–`0019` are reconciled for the target env (T-26)
- legal pages are drafts with version/status until owner approval; support contact column is
  hidden until a real contact exists
- error reporting is deferred to the Russian collector (T-03), no external analytics/CDN
- error, not-found, loading, security headers and `/api/health` exist
- open release items from `docs/PILOT_SPEC.md` are explicitly listed, not hidden
- no secrets or `.env*` files are staged

Output:

```
## Launch Check

### Ready
- item

### Blockers
- item and fix

### Warnings
- item and follow-up

### Checks Run
- command: result

### Verdict
Ready / Not ready
```
