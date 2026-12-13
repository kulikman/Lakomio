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

Read `docs/PHASE_1.md` before implementation. Build the critical order path before secondary features.

## Verification

`docs/VERIFICATION.md` is the contract for "this change works". Short version:

- Cite `file:line` for every claim about code; label assumptions explicitly.
- Say "done" only after `pnpm verify` exits `0`, with the output pasted.
- `pnpm verify` runs `scripts/verify.mjs` (env check, then lint → typecheck →
  test → audit) and fails loudly when `node_modules` is missing.
- New behaviour needs a test that failed before the fix.
- `src/lib/supabase/migrations.test.ts` enforces the migration invariants:
  RLS in the same migration, a policy per table, no `using (true)`, no client
  writes to `user_roles`, `auth.uid()` ownership, `security definer` with a
  pinned `search_path`.
- End every change report with the list of what was **not** verified.

