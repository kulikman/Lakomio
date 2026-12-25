# Rule: Security

> Читается агентами перед аудитом/review. Канон — `docs/ARCHITECTURE.md` §9,
> `docs/tz/00-foundation.md` §10, `docs/RU_DEPLOYMENT.md`.

## Supabase RLS и БД

- RLS включён на **каждой** публичной таблице; политики — в той же миграции, что создаёт
  таблицу. Проверки-инварианты: `src/lib/supabase/migrations.test.ts`; поведение RLS/ролей —
  `tests/db/sellers.sql` (CI PostgreSQL 17).
- `service_role` ключ — только на сервере. Никогда не импортируй
  `@/lib/supabase/admin.ts` из файла с `"use client"`.
- На сервере используй `supabase.auth.getUser()` (через `requireUser`/`requireRole`), а не
  `getSession()` для авторизации; роли — только из `public.user_roles`.
- `security definer` функции: `set search_path = ''`, явные `revoke`/`grant`, проверка
  роли/`auth.uid()` внутри SQL. Никаких пишущих политик для клиента на `user_roles`.
- Чувствительная логика — в Server Actions/Route Handlers/RPC, не в Edge Functions.

## Environment Variables

- Все env vars проходят через Zod-схему в `src/lib/env.ts` (`getServerEnv`/`getClientEnv`);
  прямой `process.env` запрещён ESLint (кроме серверных модулей, где это предусмотрено).
- Добавляя новый env var — обнови `.env.example`, `src/lib/env.ts` и документацию по
  размещению; не коммить `.env.local`/`.env` с реальными значениями.
- Никогда не выдумывай env vars, ключи интеграций или секреты, которых нет в коде и
  документации.

## Auth и доступ

- Проверяй сессию и роль на каждом защищённом маршруте, Server Action и Route Handler
  (`requireUser`/`requireRole`); скрытие кнопок в UI — не защита.
- Чужие объекты → 404/отказ без утечки существования; административные действия — после
  проверки роли, с причиной и записью в `audit_logs`.
- Никогда не логируй пароли, токены, телефоны, тексты запросов/PII; `logger` — JSON без
  контактов.

## API, формы и заголовки

- Все пользовательские входы валидируй Zod на сервере; на клиенте — для UX.
- Server Actions проверяют сессию/роль; CSV-экспорт дополнительно проверяет `sec-fetch-site`.
  Универсальной CSRF-проверки `Origin` в коде нет — не заявляй её наличие.
- CSP и security headers — `src/lib/security-headers.ts`, применяются в `src/proxy.ts`;
  CSP только `'self'` (без внешних скриптов, шрифтов, картинок, аналитики). Не ослабляй их
  без отдельного решения.
- Rate limiting — `src/lib/rate-limit.ts`: production требует self-hosted Redis HTTP в РФ;
  in-memory fallback только локально. Не ослабляй лимиты OTP/запросов.
- Держи `next` на актуальной патченной версии (сейчас 16.4.6, см. `package.json`).

## Protected Files

Не изменяй без явной причины и понимания эффекта:

- `supabase/migrations/**`
- `src/lib/supabase/admin.ts`
- `src/lib/env.ts`, `src/lib/ru-origin.ts`
- `src/lib/security-headers.ts`, `src/proxy.ts`
- `src/lib/rate-limit.ts`, `src/lib/consent.ts`
- `src/types/database.ts`

## Watch List

- `"use client"` компоненты, импортирующие `src/lib/supabase/admin.ts` → НИКОГДА
- Новые route handlers/actions без `requireUser`/`requireRole` → ВСЕГДА проверять
- Raw `process.env` без `env.ts` → `getServerEnv()`/`getClientEnv()`
- Новые таблицы без RLS в той же миграции → блокировать до политик
- Внешние запросы/провайдеры без адаптера и решения владельца → не добавлять
