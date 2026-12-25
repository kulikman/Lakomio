# Rule: Testing

> Читается агентами при написании тестов. Полный протокол — `docs/VERIFICATION.md`.

## Стек и уровни

- **Vitest** — unit-тесты рядом с исходниками (`*.test.ts`): доменные правила, схемы,
  презентация, утилиты, инварианты миграций (`src/lib/supabase/migrations.test.ts`).
- **SQL-тесты** — `tests/db/*.sql` на одноразовом PostgreSQL 17 в CI: `bootstrap.sql` → все
  миграции → `tests/db/sellers.sql` (включает `workshop.sql`, `customers_recipes.sql`,
  `buyer.sql`, `seller_settings.sql`, `admin.sql`) → `node scripts/check-capacity.mjs`.
- **Chrome-smoke** — `scripts/smoke-*.mjs` с локальной имитацией Supabase API (порт 54321,
  Chrome через Playwright `channel: "chrome"`): `smoke.mjs` (public routes/CSP),
  `smoke-workshop.mjs` (в CI), `smoke-buyer.mjs`, `smoke-admin.mjs`, `smoke-site.mjs`
  (локально, не в CI workflow). Скрипты используют один порт мока — запускай последовательно.
- `tests/ai-evals/` в проекте нет; не выдумывай eval-инфраструктуру.

## Правила

- Изменение поведения начинается с теста, который падает до правки; платформенные
  инварианты (RLS, роли, аудит, лимиты) — в том же изменении.
- Колокейшн: `presentation.ts` → `presentation.test.ts`; SQL-сценарий — в подключаемом
  файле `tests/db/`; для UI-сценария — шаг в соответствующем `smoke-*.mjs`.
- Минимум: happy path + edge case + error case для новой функции/правила.
- Не мокируй то, что можно проверить напрямую; не проверяй реализацию вместо поведения.
- Не оставляй `skip`/`todo` без причины; тесты не должны зависеть от реального Supabase.

## CI и локальная проверка

- `pnpm verify` (lint → typecheck → format:check → knip → test → audit:prod) — обязательный
  локальный гейт; в CI `quality` запускает `pnpm verify:offline`.
- `pnpm build` с env из CI и `pnpm test:smoke`; `node scripts/smoke-workshop.mjs`.
- Другие smoke-скрипты запускай вручную после изменений соответствующих поверхностей.
- После push смотри GitHub Actions до успеха всех обязательных проверок; красную проверку
  не игнорируй.
- Coverage не обязателен, но критичные пути (роли, RLS, запросы, лимиты, фото, аудит,
  согласия) должны иметь проверки.
