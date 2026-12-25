# Skill: /db

## Trigger
`/db [schema, migration, RLS, Supabase, RPC, Storage task]`

## Purpose
Проектирование и проверка слоя данных Lakomio: self-hosted Supabase (PostgreSQL 17, RLS,
PostgREST, Auth, Storage). В проекте нет Supabase Edge Functions и внешних интеграций без
адаптера.

## Use when

- проектирование новых таблиц/связей/индексов;
- миграции и политики RLS;
- RPC (`security definer`, `set search_path = ''`, явные `revoke`/`grant`);
- доступ к Storage (`product-drafts`/`product-photos`) и серверные чтения;
- обновление `src/types/database.ts` и SQL-тестов `tests/db/`.

## Process

1. Прочитай `docs/tz/00-foundation.md` §7–§8 и `.claude/rules/security.md`,
   `.claude/rules/data-patterns.md`.
2. Проверь текущую схему в `supabase/migrations/` и `src/types/database.ts`.
3. Спроектируй таблицы/индексы и RLS в той же миграции; опиши серверные действия/RPC,
   которым нужны привилегии, и записи `audit_logs`.
4. Опиши тесты: `tests/db/*.sql`, при необходимости `src/lib/supabase/migrations.test.ts`.
5. Проверки: `pnpm verify`, `pnpm build`, SQL-прогон CI-порядком (`tests/db/bootstrap.sql` →
   миграции → `tests/db/sellers.sql` → `node scripts/check-capacity.mjs`).

## Output

```markdown
## Database Task: [name]

### Schema
- tables, columns, constraints, indexes

### RLS & RPC
- policies, grants/revokes, `set search_path = ''`, role checks

### Server impact
- server actions / route handlers / RPC, audit events

### Files to change
- supabase/migrations/NNNN_name.sql
- src/types/database.ts
- tests/db/... and affected code

### Risks
- миграции в staging (T-26), существующие данные, производительность
```

## Guardrails

- Никогда не предлагай таблицу без RLS и политик в той же миграции.
- Не доверяй клиентскому `user_id`; проверяй `auth.uid()` и роль на сервере/в SQL.
- Не редактируй применённые миграции; только fix-forward.
- Деньги — в копейках; никаких float/money.
- Не используй Resend/Edge Functions/браузерный Supabase; внешние провайдеры — только через
  адаптер после решения владельца.
