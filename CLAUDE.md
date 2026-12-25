# Lakomio development context

Lakomio is a dessert marketplace for verified local confectioners. The first market is Volgograd.

## Non-negotiable rules

- Buyer, seller and admin are separate product surfaces sharing one identity.
- Authentication is phone OTP.
- Authorization roles live in Postgres/app metadata controlled by the server, never user metadata.
- Every exposed table is created with RLS and explicit policies.
- One order belongs to one seller.
- Payment, payout, SMS and delivery providers are adapters.
- Never invent product listings, reviews, nutrition values or seller claims.
- AI-generated dessert photos are not allowed.
- Keep secrets server-only and make write operations idempotent.

Stages 1–4 (website, buyer cabinet, seller cabinet, admin) are implemented in
`main`; their cross-stage contract is `docs/tz/00-foundation.md`, and open
decisions are listed in `docs/tz/README.md`. Stage 5 (mobile app) is deferred
until stages 1–4 acceptance and `/api/v1` are complete. Before changing
behavior, read `docs/ARCHITECTURE.md`, `docs/PILOT_SPEC.md` and the relevant
`docs/tz/*.md`; use `docs/PHASE_1.md` only as the historical foundation scope.

## Verification

`docs/VERIFICATION.md` is the contract for "this change works". Short version:

- Cite `file:line` for every claim about code; label assumptions explicitly.
- Say "done" only after `pnpm verify` exits `0`, with the output pasted.
- `pnpm verify` runs `scripts/verify.mjs` (env check, then lint → typecheck →
  format:check → knip → test → audit:prod) and fails loudly when `node_modules`
  is missing.
- New behaviour needs a test that failed before the fix.
- `src/lib/supabase/migrations.test.ts` enforces the migration invariants:
  RLS in the same migration, a policy per table, no `using (true)`, no client
  writes to `user_roles`, `auth.uid()` ownership, `security definer` with a
  pinned `search_path`.
- End every change report with the list of what was **not** verified.

