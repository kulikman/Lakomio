# Дизайн: закрытие Phase 1 (роли, онбординг кондитера, согласия)

> **Исторический документ (13.12.2026).** План/дизайн сохранён для прослеживаемости; часть
> утверждений о состоянии репозитория устарела (например, «локального стека нет»,
> «supabase/config.toml отсутствует», объём этапа). Актуальное состояние — [README.md](../../../README.md)
> и [docs/tz/README.md](../../tz/README.md); миграции — `0001`–`0019`.


Дата: 2026-12-13
Статус: на утверждении

## 1. Зачем

Критерий Phase 1 (`docs/PHASE_1.md:30`) — «пользователь входит по телефону, имеет корректные роли и изолированные данные; поверхности собираются». Вход и RLS закрыты, но ролей в продукте нет: `user_roles` никто не пишет, кондитер не может подать заявку, `/admin` открыт всем, согласия не фиксируются. Из-за этого каталог навсегда пуст: кондитера неоткуда взять, кроме ручного SQL.

## 2. Цели

1. Проверка ролей на сервере и закрытие административного контура.
2. Заявка кондитера → модерация → выдача роли `seller` с аудитом.
3. Фиксация согласий при первом входе, с версией документа.
4. Каркас кабинета кондитера: статус заявки, без CRUD изделий.
5. Всё покрыто тестами; `pnpm verify` зелёный.

## 3. Не-цели

- CRUD изделий, загрузка фото, витрина (Этап 2).
- Заказы, корзина, оплата, доставка.
- Отзывы, уведомления в UI.
- Юридические тексты: механизм версионирования делается, текст документов — от Антона.

## 4. Анти-цели

- Покупатель видит `/admin` или очередь модерации.
- Владелец заявки может сам поставить себе `verified` или выдать роль.
- Согласие фиксируется до аутентификации или «задним числом» без действия человека.
- Модерация без записи в `audit_logs`.

## 5. Принятые развилки

1. **Где проверяются роли:** `requireRole()` в серверных страницах/лейаутах, не в `src/proxy.ts`. Прокси остаётся про сессию и заголовки; проверка роли — там, где она нужна, и без запроса к БД на каждый переход.
2. **Модель заявки:** переиспользуем `public.sellers` со статусом `pending`. Публичная политика `Verified sellers are public` уже скрывает такие строки. Добавляем `reviewed_by`, `reviewed_at`, `moderator_comment` и статус `rejected`.
3. **Согласия:** отдельный экран `/consent` после первого входа; запись в `user_consents` от аутентифицированного пользователя (там уже есть политика `insert` для своих строк).

**Разделение путей записи** (следствие развилки 1): пользовательские записи (заявка кондитера) идут под `auth.uid()` через RLS; привилегированные операции (верификация, выдача роли) — серверный экшен после `requireRole(['admin','moderator'])` через `createAdminClient()` (`src/lib/supabase/admin.ts:15`) плюс `writeAuditLog`. Это осознанная граница: RLS защищает данные пользователя, service role используется только после проверки роли и всегда с аудитом.

## 6. Схема данных

Две миграции, потому что `ALTER TYPE ... ADD VALUE` нельзя использовать в том же транзакции, где значение применяется в политике.

`0008_seller_verification.sql`:

```sql
alter type public.seller_status add value if not exists 'rejected';

alter table public.sellers
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists moderator_comment text
    check (moderator_comment is null or char_length(moderator_comment) <= 1000),
  add column if not exists applied_at timestamptz not null default now();
```

`0009_seller_application_policies.sql` — доступ владельца к собственной заявке:

```sql
create policy "Owners read own seller" on public.sellers
  for select to authenticated
  using ((select auth.uid()) = profile_id);

create policy "Owners apply as seller" on public.sellers
  for insert to authenticated
  with check ((select auth.uid()) = profile_id and status = 'pending');

create policy "Owners edit own seller while pending" on public.sellers
  for update to authenticated
  using ((select auth.uid()) = profile_id and status in ('pending', 'rejected'))
  with check ((select auth.uid()) = profile_id and status = 'pending');
```

`with check (status = 'pending')` — единственный механизм, который не даёт владельцу поставить себе `verified`: любая попытка меняет строку так, что она не проходит проверку. Повторная подача после отказа работает: старая строка `rejected`, новая — `pending`.

Пишущих политик на `user_roles` не появляется: роль выдаёт только серверный экшен.

## 7. Код

```
src/lib/auth/
  roles.ts            getCurrentRoles(), requireRole(allowed)  — server-only
  roles.test.ts       resolveRoleGate(roles, allowed) -> "ok" | "login" | "forbidden"
src/features/consent/
  index.ts
  lib/document.ts     CONSENT_TYPES, CURRENT_LEGAL_VERSION, missingConsents(accepted, version)
  lib/document.test.ts
  lib/repository.ts   getAcceptedConsents(userId)
  actions.ts          acceptConsents()
src/features/seller/
  index.ts
  lib/schema.ts       sellerApplicationSchema (display_name 2..80, slug, about<=2000, city_id uuid)
  lib/schema.test.ts
  lib/repository.ts   getOwnApplication(userId)
  actions.ts          submitApplication()
src/features/admin/
  index.ts
  lib/transitions.ts  decideVerification(current) -> 'verified' | 'rejected' | null
  lib/transitions.test.ts
  lib/repository.ts   listPendingApplications()
  actions.ts          verifySeller(), rejectSeller()
```

Страницы:

- `src/app/admin/page.tsx` — `requireRole(['admin','moderator'])`, иначе `notFound()`; очередь заявок и кнопки «Подтвердить» / «Отклонить» с комментарием.
- `src/app/seller/cabinet/page.tsx` — требует аутентификации; три состояния: заявки нет (форма), `pending`/`rejected` (статус + комментарий модератора), `verified` (роль выдана, витрина в следующем шаге).
- `src/app/consent/page.tsx` — экран согласия: чекбоксы по типам, кнопка «Продолжить»; текст документов — плейсхолдер, помеченный как черновик.

Гейт согласия: в `verifyOtp` (`src/features/auth/actions.ts`) после успешной проверки кода — если `missingConsents(...)` не пуст, `redirect("/consent")`, иначе в каталог. `acceptConsents` пишет по строке на каждый принятый тип, идемпотентно (`upsert` по `unique (user_id, consent_type, document_version)`), затем `writeAuditLog({action: "consent.accepted"})` и редирект в каталог.

Верификация кондитера (`src/features/admin/actions.ts`):

1. `requireRole(['admin','moderator'])`;
2. `update sellers` через `createAdminClient()`: `status='verified'`, `verified_at=now()`, `reviewed_by`, `reviewed_at`, `moderator_comment`;
3. `insert into user_roles (user_id, role) values (..., 'seller')` через `onConflict().ignore()` — идемпотентно;
4. `writeAuditLog` дважды: `seller.verification_reviewed` и `role.granted` (действия уже объявлены в `src/lib/audit.ts:6-15`).

Отказ — то же самое со `status='rejected'` и обязательным комментарием, без выдачи роли.

## 8. Тесты

| Что | Файл | Проверяет |
| --- | --- | --- |
| Инварианты SQL | `src/lib/supabase/migrations.test.ts` | новые политики, отсутствие `using (true)`, `user_roles` без пишущих политик |
| Гейт ролей | `src/lib/auth/roles.test.ts` | `resolveRoleGate`: аноним → login, чужая роль → forbidden, своя → ok |
| Согласия | `src/features/consent/lib/document.test.ts` | отсутствующие типы, устаревшая версия документа, повторная проверка пустая |
| Схема заявки | `src/features/seller/lib/schema.test.ts` | короткое имя, плохой slug, длинное описание, валидный случай |
| Переходы модерации | `src/features/admin/lib/transitions.test.ts` | `pending` → verified/rejected, повторная модерация `verified` → null |

RLS на живой базе проверяется локальным Supabase (`supabase start` + `supabase migration up --local`), как для `0007`: под `anon` заявки не видны, под владельцем — видна только своя, `update status='verified'` отбивается политикой; `update` чужой заявки — 0 строк.

## 9. Порядок работ

1. `feat(db): add seller verification columns and application policies` — миграции 0008/0009, типы, тест `migrations.test.ts`.
2. `feat(auth): add role gate helper and close admin surface` — `roles.ts`, `requireRole` в `/admin`.
3. `feat(consent): capture legal consent on first login` — механизм, экран, гейт в `verifyOtp`, аудит.
4. `feat(seller): let a confectioner apply from the cabinet` — схема, экшен, страница кабинета.
5. `feat(admin): review seller applications and grant the seller role` — очередь, верификация/отказ, аудит, роль.
6. `docs: describe phase 1 closure and update launch checklist`.

## 10. Риски

- **`ADD VALUE` и транзакции.** Разнесено на две миграции; при `supabase db push` порядок файлов гарантирован.
- **Юридический текст.** Экран согласия работает с плейсхолдером и версией `2026-12-13`; перед запуском текст меняется, версия бампается — старые согласия остаются в истории как факт.
- **Права `city_id`.** Заявка требует город из `public.cities`; сейчас там нет данных. Нужен либо ручной инсерт города, либо выбор из пустого списка — в плане города заводит сервер (service role), форма принимает `city_id` из селекта.
- **Кабинет без роли.** `/seller/cabinet` доступен любому аутентифицированному, чтобы подать заявку; роль `seller` нужна только для будущей витрины. Это осознанно: иначе подать заявку некому.

## 11. Что осталось строителю

- Тексты документов согласия и дата версии.
- Правила модерации (какие данные кондитера проверяем) — по решению Антона хранится только решение, комментарий и автор, без ИНН и документов.
- Заведение городов: список активных городов Волгоградской области — продуктовые данные, не выдумываем.
