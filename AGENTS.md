# Repository instructions

This repository contains Lakomio product code only.

Before changing behavior:

1. Read `docs/ARCHITECTURE.md`, `docs/tz/README.md` and the relevant `docs/tz/*.md`
   (`docs/PHASE_1.md` is the historical foundation scope).
2. Keep buyer, seller and admin boundaries explicit.
3. Add RLS in the same migration as every exposed table.
4. Do not bind domain logic directly to a payment, SMS or delivery vendor.
5. Run `pnpm verify` before shipping.

## Verification protocol

Details and the definition of done live in `docs/VERIFICATION.md`. These rules
are not optional for humans or agents:

1. A claim about code cites `path/to/file.ts:line`. Without a citation it is an
   assumption and must be labelled as one.
2. Never report "done" without pasting the command that was run and its exit code.
3. `pnpm verify` is the only accepted proof; `pnpm verify:offline` when the
   registry is unreachable. A failing environment is reported as a broken
   environment, never as a passing check.
4. Check version-sensitive APIs (Next, React, TypeScript, Zod, ESLint) against
   `node_modules` or official docs, not memory.
5. One concern per change. Refactors go in a separate change.
6. Behaviour changes start with a failing test. Platform invariants (RLS, roles,
   audit) ship with tests in the same commit.
7. Every change report ends with an explicit "not verified" list.
8. A new test or check is only trusted after it has been shown failing on
   intentionally broken code.

## Admin access changes

For every new or changed admin page, server action, API, or returned field:

1. Define who may open the page, read each class of data, and perform each
   action in the access matrix in `docs/tz/04-admin.md`. Include combined roles.
2. Verify authorization on the server and at the database boundary where
   applicable. Check the response payload, including masked or omitted fields.
3. Extend `scripts/smoke-admin.mjs` with allowed and denied cases. Cover direct
   URLs and data responses as well as navigation and buttons. For database
   permissions or RPC changes, extend `tests/db/admin.sql` with grant, revoke,
   and denied cases for the affected roles.

