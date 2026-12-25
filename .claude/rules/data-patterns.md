# Rule: Data Patterns

> Читается перед изменением запросов, мутаций, пагинации и работы с Storage. Проект —
> Next.js App Router + self-hosted Supabase (PostgreSQL/RLS/RPC/Storage).

## 1. Server Actions (мутации)

```ts
"use server";
// 1) requireUser()/requireRole(...)
// 2) Zod-валидация FormData/входа
// 3) RPC или репозиторий (мутация)
// 4) revalidatePath(...)
```

- Все мутации — через Server Actions/тонкие route handlers; не делай raw `fetch` к своему
  API из клиентских компонентов.
- Серверные действия возвращают состояние формы (`useActionState`), а не бросают
  необработанные ошибки в UI; ошибки БД логируй через `logger` без PII.
- Идемпотентность: используй RPC с проверками и уникальные ограничения (например,
  `(customer_id, submission_id)` у запросов, `submission` у фото/изделий).
- После изменения каталога/витрины/кабинетов вызывай `revalidatePath` (см.
  `src/features/seller/workshop-actions.ts`, `src/features/admin/actions.ts`).

## 2. Клиент Supabase

- `createClient()` из `src/lib/supabase/server.ts` — пользовательская сессия + RLS.
- `createAdminClient()` из `src/lib/supabase/admin.ts` — только на сервере, только там,
  где операция требует `service_role` (админка после `requireRole`, приём запроса, запись
  рецепта/аудита/экспорта).
- Браузерного Supabase-клиента и Realtime в проекте нет: CSP `'self'`, данные в браузер
  приходят через RSC/Server Actions; не добавляй `createBrowserClient` без отдельного
  решения владельца.

## 3. Пагинация

- В пилоте используется offset-пагинация Supabase `.range(from, to)` с фиксированным
  размером (20 для каталога/кабинетов, 50 для аудита) и выборкой `+1` строки для `hasMore`
  (см. `src/features/catalog/lib/repository.ts`).
- Offset считается от размера страницы (`CATALOG_PAGE_SIZE`), а не от размера выборки с
  `+1`; при переполнении/некорректном `page` — нормализация и понятное пустое состояние.
- Для больших таблиц в будущем (L2) допустим cursor-подход, но не меняй контракт `?page=`
  без обновления ТЗ и тестов.

## 4. Storage и фото

- Бакеты: `product-photos` (публичные legacy-URL) и `product-drafts` (закрытые файлы).
- Управляемые фото отдаются через `/api/photos/[id]` с проверкой доступа/публикации;
  админские фото — через `/api/photos/[id]`/`/admin/content/photo/[id]` после проверки роли.
- Никогда не храни файлы в БД; ограничивай тип/размер (JPEG/PNG/WebP, лимиты из ТЗ),
  конвертируй в WebP через `sharp` и не логируй содержимое/метаданные.
- Не делай бакеты публичными по умолчанию; старые публичные URL нельзя отозвать —
  учитывай это при удалении/архивации.

## 5. Ошибки и состояния

- Различай «пусто» и «ошибка загрузки»: ошибка запроса должна доходить до error boundary/
  error-состояния с повтором (см. `src/app/catalog/error.tsx`), а не рендериться пустым
  списком.
- В ошибках UI не раскрывай SQL/стеки/секреты; `logger` пишет JSON без контактов и тел
  запросов.

## 6. SQL и типы

- Таблица + RLS + политики — в одной миграции; `security definer` — `set search_path = ''`,
  явные `revoke`/`grant`, проверка роли/`auth.uid()` в SQL.
- После изменения схемы обновляй `src/types/database.ts` (`pnpm supabase:types`) и
  SQL-тесты `tests/db/*.sql`.
