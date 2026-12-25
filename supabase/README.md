# Supabase

Database migrations, RLS policies and SQL test bootstrap for Lakomio. Production uses a
self-hosted Supabase stack (PostgreSQL, Auth, PostgREST, Storage) in the Russian region; the
repository does not contain remote project credentials.

## Layout

```
supabase/
├── migrations/        # numbered SQL migrations: 0001_init_profiles.sql … 0019_admin_console.sql
├── config.toml        # local Supabase CLI configuration (dev/test only)
└── README.md          # this file
```

`supabase/migrations/0001_init_profiles.sql` is the canonical example of a user-owned table:
same-migration RLS, explicit policies, `set search_path = ''` for `security definer`
functions, and explicit `revoke`/`grant`. Copy that structure for every new table.

## Workflow

### Local development

```bash
# one-time: install Supabase CLI and start the local stack
supabase start
supabase db reset    # wipes + re-applies all migrations from scratch
```

For CI-style verification without a local stack, the database job uses a disposable
PostgreSQL 17:

```bash
psql -X -v ON_ERROR_STOP=1 -f tests/db/bootstrap.sql
for migration in supabase/migrations/*.sql; do
  psql -X -v ON_ERROR_STOP=1 -1 -f "$migration"
done
psql -X -v ON_ERROR_STOP=1 -f tests/db/sellers.sql
node scripts/check-capacity.mjs
```

`tests/db/sellers.sql` includes the workshop, customers/recipes, buyer, seller settings and
admin suites. Do not push migrations to a shared remote project for validation.

### Creating a new migration

Use the next four-digit number and a descriptive snake_case name, for example
`0020_next_change.sql` (the numbering is enforced by the repository convention, not by a
timestamp). Edit the file so that schema **and** RLS policies live in the same migration —
never ship a table without its policies.

### Applying to a self-hosted / remote project

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Before applying to staging or production, confirm migration history (T-26 in
`docs/PILOT_SPEC.md`) and take a restorable backup. In production `supabase db push` is
performed from the trusted Russian environment, not from CI logs or PRs.

### Regenerating TypeScript types

After every schema change:

```bash
pnpm supabase:types
```

This rewrites `src/types/database.ts` — commit the diff together with the migration.

## Rules

1. **One table → one owning module.** Other modules call the owner's public functions, never
   raw SQL against foreign tables.
2. **RLS in the same migration** as the table. Never `alter table … enable row level
   security` in a separate file later.
3. **`security definer` functions** must use `set search_path = ''`, explicit
   `revoke all on function … from public, anon` and an explicit grant only to the roles that
   need it. Role checks (`requireRole`, `auth.uid()`) live in SQL/server code.
4. **Never modify a shipped migration.** Fix-forward with a new file.
5. **Idempotency and audit.** Privileged mutations are idempotent and record critical actions
   in `audit_logs`; tests for platform invariants ship with the same change.
