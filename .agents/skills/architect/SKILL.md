# Skill: /architect

## Trigger
`/architect [feature or system description]`

## Purpose
System design advisor для Lakomio. См. `docs/ARCHITECTURE.md`, `docs/tz/00-foundation.md`
§8 и реальную структуру `src/features/*`.

## Process

1. **Понять фичу:** что видит пользователь, какие данные читаются/меняются, кто имеет доступ.
2. **Слой данных:** таблицы/колонки/индексы, RLS в той же миграции, RPC и idempotency,
   аудит критичных действий.
3. **Серверный слой:** Server Actions с Zod, серверные чтения через `lib/repository.ts`,
   route handlers только для `/api/health`, `/api/photos/[id]`, CSV и будущего `/api/v1`.
   Не предлагай Supabase Edge Functions, Resend и внешние API без адаптера.
4. **UI:** страницы/компоненты в `src/app` и `src/features/<name>/ui`; Server Components по
   умолчанию, `"use client"` только для интерактивности; `src/config/routes.ts` для маршрутов.
5. **Порядок:** миграция → RLS → типы → серверные действия/RPC → UI → тесты (`*.test.ts`,
   `tests/db/*.sql`, при необходимости `scripts/smoke-*.mjs`).

## Output Format

```markdown
## Feature: [name]

### Data Model
[table definitions / indexes / constraints]

### RLS Policies & RPC
[policy definitions, grants, audit]

### Server / Actions
[server actions, repositories, route handlers]

### Component Tree
[pages, server/client components, feature placement]

### Implementation Order
1. Migration + RLS
2. Types
3. Server actions / RPC
4. UI
5. Tests

### Risks
[potential problems / open questions from docs/tz]
```

## Guardrails

- Не выдумывай API routes, таблицы, env vars и фичи, которых нет в docs/tz.
- Учитывай границы `eslint.config.mjs` (домен чистый, фичи не импортируют друг друга).
- Внешние провайдеры, платежи, push и email — только после отдельного решения владельца.
