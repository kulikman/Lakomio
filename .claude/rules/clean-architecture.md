# Rule: Clean Architecture + SOLID

> Читается агентами перед написанием feature-логики. Смотри существующие фичи
> `src/features/{auth,catalog,buyer,seller,admin}` и `docs/tz/00-foundation.md` §8.1.

## Слои и направление зависимостей

```
src/app/           маршруты, server actions-обёртки, route handlers (тонкие)
src/features/*/    ui/ (компоненты), lib/ (repository, presentation, схемы), actions.ts (server actions), index.ts (public API)
src/domain/        чистые типы и правила (деньги, статусы/переходы, продукт)
src/lib/           инфраструктура: env, supabase, auth/roles, consent, audit, rate-limit, logger
src/components/    общие компоненты (brand, layout, ui)
```

- `src/domain` не импортирует `@/lib`, `@/features` и npm-пакеты (только типы).
- Фича не импортирует другую фичу напрямую; общее — через `src/domain`, `src/components`,
  `src/lib`. Внешние импорты — через `@/features/<name>` (public API `index.ts`).
- Границы проверяет `eslint.config.mjs` (`eslint-plugin-boundaries`, `no-restricted-imports`).

## Паттерны проекта

### Server Action

```ts
"use server";

export async function doAction(prev: State, formData: FormData): Promise<State> {
  const user = await requireUser(); // или requireRole([...])
  const parsed = schema.safeParse(...);
  if (!parsed.success) return { error: "..." };
  // вызов RPC или репозитория; запись аудита — на сервере
  revalidatePath("/нужный-путь");
  return { ok: true };
}
```

- Server Action тонкий: проверка сессии/роли → Zod → вызов RPC/репозитория → `revalidatePath`.
- Ошибки возвращаются в типизированном состоянии формы (`useActionState`); бизнес-тексты —
  понятные пользователю, без утечки деталей БД/секретов.
- Привилегированные операции (админка, приём запроса, экспорт CSV) дополнительно проверяют
  роль и пишут аудит; идемпотентность обеспечивается RPC/уникальными ограничениями.

### Repository

- Файлы `src/features/<name>/lib/repository.ts` инкапсулируют запросы Supabase.
- Пользовательские чтения — через `createClient()` с сессией (RLS); сервисный ключ
  (`createAdminClient()`) — только на сервере после проверки роли (`src/features/admin/lib/repository.ts`).
- Ошибки БД не превращай в «пустой список»: там, где пустота означает сбой, бросай ошибку
  и показывай error boundary/состояние ошибки с повтором.

### Presentation / Domain

- Чистая логика форматирования и подписей — в `lib/presentation.ts` и `src/domain`;
  покрывай её unit-тестами (Vitest, рядом с файлом).
- SQL-инварианты, роли, RLS, аудит, лимиты — в `tests/db/*.sql` (CI PostgreSQL 17) и
  `src/lib/supabase/migrations.test.ts`.
- Browser-smoke сценарии — `scripts/smoke-*.mjs` (Chrome + локальная имитация API).

## Чего не делать

- Не импортировать `src/lib/supabase/*` напрямую в `src/domain` или `ui`-компоненты ради
  обхода границ.
- Не вызывать `service_role` из клиентских компонентов.
- Не вводить `src/features/orgs`, `api/use-case.ts`, Drizzle/Prisma-паттерны из шаблона:
  в проекте своя структура, RPC и Supabase-клиент.
- Не обходить проверки типов/линтера/границ ради скорости.
