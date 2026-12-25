# Rule: Architecture

> Читается агентами перед проектированием и правками. Источник истины —
> `docs/ARCHITECTURE.md`, `docs/tz/00-foundation.md` §8 и реальные файлы.

## Структура проекта

```
src/
├── app/                  # Next.js App Router: публичные страницы, /account, /seller, /admin,
│                         # /legal, /api/health, /api/photos/[id], /api/cron/*, seller CSV
├── components/           # brand, layout (Header/Footer), ui/Button, Composition
├── config/               # routes.ts (canonical routes + sitemap), site.ts
├── domain/               # чистые правила без внешних зависимостей (catalog, orders/status)
├── features/             # auth, catalog, buyer, consent, seller, admin
│   └── <name>/           # actions.ts, lib/ (repository, presentation), ui/, index.ts
├── lib/                  # env, supabase, auth/roles, consent, audit, rate-limit, logger,
│                         # security-headers, request-ip, navigation
├── types/                # database.ts (generated Supabase types)
└── proxy.ts              # Next 16 proxy: session refresh + security headers
```

## Source Of Truth

- Сначала читай реальные файлы и существующие контракты, потом предлагай изменения.
- Не выдумывай сервисы, модули, API contracts, database columns или feature boundaries.
- Если нужного контракта нет, сначала зафиксируй этот факт, а не маскируй предположением.
- Границы фич и запреты импортов заданы в `eslint.config.mjs`; домен (`src/domain`) не
  импортирует `@/lib`, `@/features` и npm-пакеты (кроме типов). Внешние импорты фичи — через
  её публичный API `@/features/<name>`; внутренние пути не импортируй из других фич.
- Не меняй роль файла без явной причины: `src/proxy.ts`, `src/lib/env.ts`,
  `src/lib/security-headers.ts`, `src/types/database.ts`, миграции — специальные файлы.

## Маршруты и навигация

- Канонические маршруты — в `src/config/routes.ts` (`public`, `sitemap`); добавляя маршрут,
  обновляй `src/config/routes.test.ts` и при необходимости `src/app/sitemap.ts`.
- Публичная шапка/подвал скрываются на `/admin` и `/admin/*`; у `/account` и админки свои
  layout'ы с проверкой роли/сессии на сервере (`requireUser`, `requireRole`).
- Не добавляй требования вроде «Breadcrumbs на каждом маршруте»: в проекте их нет.
- Не используй route groups и старые пути шаблона (`(auth)`, `(dashboard)`, `constants.ts`).

## Компоненты

- Используется в 2+ местах или общий для поверхностей → `src/components/` или UI фичи.
- Специфичен для одной страницы и < 50 строк → оставляй inline.
- Файл > 150 строк → дели на части.
- Логика + presentation перемешаны → разделяй (`lib/presentation.ts` / `ui/*`).
- Новые/изменяемые элементы интерфейса — на семантических токенах `src/app/globals.css`
  (T-21), без внешних шрифтов и картинок.

## Data Flow

- Server Components фетчат данные через репозитории фич (`lib/repository.ts`) под RLS
  пользовательской сессии; мутации — Server Actions с Zod-валидацией или RPC.
- Привилегированные операции (админка, приём запроса, запись аудита/рецепта) идут через
  серверный код после `requireRole`/проверки сессии; `service_role` — только на сервере.
- Клиентские компоненты получают данные пропсами; браузерный Supabase/Realtime не
  используется (CSP только `'self'`, РФ-размещение).
- Route Handlers — для health, выдачи фото `/api/photos/[id]`, CSV-экспорта и будущего
  `/api/v1`; не создавай Supabase Edge Functions.
- Уведомления создаются серверными триггерами в `notifications` (без блокировки запроса).

## Caching (Next 16)

- Страницы, читающие сессию/БД, динамические; мутации вызывают `revalidatePath(...)`.
- Кэширование через `"use cache"`/`cacheLife`/`cacheTag` в пилоте не используется — если
  вводишь, делай явно, с инвалидацией и проверкой; не полагайся на implicit memoization.
- Не используй `next: { revalidate }` для Supabase-запросов.

## Metadata

- Root layout: `title.template` из `siteConfig` (`src/config/site.ts`).
- Динамические страницы → `generateMetadata()` (см. витрину `/catalog/[slug]`).
- OG image/icon — локальные (`src/app/opengraph-image.tsx`, `src/app/icon.tsx`), без внешних
  запросов.
