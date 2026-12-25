# Instincts — Architectural Decision Rules

> Правила архитектурных решений для Lakomio. Приоритет выше у `CLAUDE.md`,
> `docs/ARCHITECTURE.md`, `docs/tz/00-foundation.md` и `docs/VERIFICATION.md`; этот файл —
> краткая шпаргалка агента.

## Компоненты

- UI-элемент используется в 2+ местах → `src/components/` или `ui/` фичи; страничный и
  < 50 строк — inline; файл > 150 строк — разделить; логика отдельно от presentation.
- `"use client"` только для браузерных API/интерактивности; данные по умолчанию — Server
  Components; формы — `useActionState` + Server Action.
- Новые/изменённые элементы интерфейса — на семантических токенах (`src/app/globals.css`),
  без внешних шрифтов, картинок и аналитики.

## Маршруты и навигация

- Маршруты — фактические пути приложения (`src/app/*`), канонический список и sitemap —
  `src/config/routes.ts`; добавляя маршрут, обнови `src/config/routes.test.ts`.
- Публичная шапка/подвал скрываются на `/admin` и `/admin/*`; `/account`, `/seller/cabinet`,
  `/admin` имеют собственные layout'ы с проверкой сессии/роли.
- Breadcrumbs в проекте не используются — не добавляй их как обязательное требование.
- Не используй route groups `(auth)`/`(dashboard)` и `constants.ts` из старого шаблона.

## Данные и мутации

```
Публичные данные       → Server Component + репозиторий фичи под RLS
Данные пользователя    → Server Component после requireUser/requireRole
Мутации                → Server Action (Zod) или RPC; затем revalidatePath
Привилегированные      → сервер после requireRole, service_role только на сервере, аудит
Фото                   → Storage product-drafts через /api/photos/[id] с проверкой доступа
Экспорт CSV            → route handler с проверкой роли и sec-fetch-site, аудит
Уведомления            → таблица notifications (серверные триггеры), без внешних рассылок
```

- Не используй браузерный Supabase и Supabase Realtime: браузер ходит только на свой origin
  (CSP `'self'`), данные приходят через RSC/Server Actions.
- Не используй Supabase Edge Functions, Vercel Cron/Deploy и внешние SaaS-интеграции без
  решения владельца и адаптера в РФ-контуре.
- Ошибка БД не должна выглядеть пустым списком: error boundary/состояние ошибки с повтором.

## База и миграции

- Таблица + RLS + политики — в одной миграции; `security definer` — `set search_path = ''`,
  явные `revoke`/`grant`, проверка роли/`auth.uid()` в SQL.
- Никогда не редактируй применённые миграции; исправляй новой миграцией.
- SQL-инварианты — `tests/db/*.sql` и `src/lib/supabase/migrations.test.ts`; после изменения
  схемы обновляй `src/types/database.ts` (`pnpm supabase:types`).
- Деньги — в копейках (`bigint`/`formatKopecks`); запись идемпотентна; критичные действия
  и раскрытия контактов пишутся в `audit_logs`.

## Производительность и кэш

- Независимые запросы — `Promise.all`; изображения — `next/image` с размерами/`sizes`
  (управляемые фото с `unoptimized`), локальные шрифты.
- Персональные страницы не кэшируются; мутации вызывают `revalidatePath`.
- `"use cache"`/`cacheLife`/`cacheTag` в пилоте не применяются; вводить только явно с
  инвалидацией. Не используй `next: { revalidate }` для Supabase.
- Метрики — Lighthouse/локальные замеры; Vercel Speed Insights и внешняя аналитика
  запрещены.

## Безопасность

- RLS на каждой публичной таблице; роли только в `public.user_roles`; `service_role` никогда
  не попадает в клиентский бандл.
- Проверяй сессию/роль на сервере (`requireUser`/`requireRole`), а не только скрытием кнопок.
- Все входы — Zod; секреты и PII не логируются; env — только через `src/lib/env.ts`.
- CSP/security headers — `src/lib/security-headers.ts` + `src/proxy.ts`, только `'self'`.
- Rate limiting production — Redis HTTP в РФ (`src/lib/rate-limit.ts`), in-memory только
  локально.

## Ошибки, состояния и SEO

- Глобальные `error.tsx`, `not-found.tsx`, `loading.tsx`, `global-error.tsx`; у каталога —
  свой `src/app/catalog/error.tsx`. Ошибки — человеческий текст, retry, `digest` без PII;
  ошибки браузера отправляются только в собственный сборщик РФ (T-03, пока открыт).
- Root layout — `title.template` из `siteConfig`; динамические страницы —
  `generateMetadata`; `robots.ts`/`sitemap.ts` синхронизированы с `src/config/routes.ts`.
- `public/llms.txt` содержит актуальное описание Lakomio.

## Когда спрашивать владельца

- Новый внешний провайдер/сервис (SMS, платежи, push, email, аналитика) или изменение
  размещения РФ.
- Юридические тексты, контакт поддержки, роли `support`/`finance`/`moderator` вне бутстрапа.
- Изменение схемы, которое может затронуть существующие данные, или удаление данных.
- Неясный scope/продуктовое решение (см. открытые вопросы `docs/tz/README.md`).

## Доменные правила Lakomio

- Один запрос/заказ — один кондитер; телефон покупателя передаётся кондитеру только по
  отдельному согласию в форме запроса.
- Не выдумывать изделия, отзывы, КБЖУ, состав и аллергены; AI-фото десертов запрещены.
- Платежи, депозиты, возвраты, доставка, чат и отзывы — вне пилота.
- Мобильное приложение (этап 5) отложено до завершения приёмки этапов 1–4.
