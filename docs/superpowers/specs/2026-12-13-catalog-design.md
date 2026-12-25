# Дизайн: каталог из Postgres + серверный вход (объём A)

> **Исторический документ (13.12.2026).** План/дизайн сохранён для прослеживаемости; часть
> утверждений о состоянии репозитория устарела (например, «локального стека нет»,
> «supabase/config.toml отсутствует», объём этапа). Актуальное состояние — [README.md](../../../README.md)
> и [docs/tz/README.md](../../tz/README.md); миграции — `0001`–`0019`.


Дата: 2026-12-13
Статус: на утверждении

## 1. Зачем

Шаг закрывает половину критерия Phase 1 (`docs/PHASE_1.md:30`): человек входит по телефону и видит данные, которые реально лежат в базе, а не заглушку. Сейчас вход реализован целиком в браузере (`src/app/login/page.tsx:24,31`), а каталог — статичная страница с плашкой «каталог готовится к запуску» (`src/app/catalog/page.tsx:22`). Таблиц кондитеров и изделий нет.

Ценность не в красоте витрины, а в том, что после этого шага правила продукта становятся проверяемыми: «в каталоге только проверенные кондитеры», «черновик не виден покупателю», «чужой человек не прочитает то, что ему не положено», «SMS нельзя жечь скриптом».

## 2. Цели

1. Таблицы `sellers`, `products`, `product_photos` с RLS и индексами в одной миграции.
2. Публичный каталог читает опубликованные изделия проверенных кондитеров из Postgres.
3. Доменные типы и фича-модуль, соответствующие уже включённым правилам `eslint-plugin-boundaries`.
4. Вход по телефону переносится на сервер: валидация, лимиты попыток, аудит.
5. Все новые правила закрыты тестами; `pnpm verify` зелёный.

## 3. Не-цели

- CRUD кондитера: создание и редактирование изделий, загрузка фото через UI, модерация.
- Поиск, интерактивные фильтры, сортировка кроме «сначала новые».
- Карточка изделия, корзина, заказы, оплата, доставка.
- Календарь доступности и предзаказ на дату.
- Каталог по другим городам: только активные города, на старте Волгоград.

## 4. Анти-цели (считаем провалом, даже если работает)

- В каталоге появилось изделие, которое никто не заводил руками (демо-данные в проде).
- Покупатель видит черновик, архив или кондитера со статусом `pending`/`suspended`.
- Отправку SMS можно вызывать без ограничений.
- Запрос каталога идёт от service role (обходит RLS) «чтобы проще».

## 5. Ограничения

- `AGENTS.md`: RLS в той же миграции, что и таблица; вендоры платежей/SMS — адаптеры.
- `CLAUDE.md`: роли в БД, а не в metadata; писать только идемпотентно; не выдумывать карточки, отзывы и характеристики.
- `docs/VERIFICATION.md`: каждая новая таблица автоматически проверяется `src/lib/supabase/migrations.test.ts`.
- Локального Supabase нет: `supabase/config.toml` отсутствует, `supabase start` не поднимался. Миграция проверяется статически, применяется в проекте Supabase отдельно.
- `src/types/database.ts` поддерживается руками (сгенерированный файл заменён), значит типы таблиц надо дописать там же.

## 6. Подходы

**1. Домен + фича-модуль (выбран).** `src/domain/catalog/` — чистые типы без зависимостей, `src/features/catalog/` — репозиторий, маппер, публичный `index.ts`, страница тонкая. Совпадает с настройками `eslint.config.mjs`: типы `domain` и `feature` уже описаны, кросс-фичевые импорты запрещены, поэтому структура не спорит с линтером. Цена: 9–11 файлов.

**2. Прямо в `src/lib/` + страница.** Вдвое меньше файлов, но при появлении карточки изделия и фильтров `src/lib/catalog.ts` начнёт смешивать запросы, маппинг и форматирование, и переезд заденет страницы.

**3. Только SQL + чтение в `page.tsx`.** Быстрее всех, но запрос и разметка в одном файле: тестируется только SQL, а маппинг строк в представление остаётся непроверенным.

Выбран подход 1 по причине из `docs/ARCHITECTURE.md:25` — модульный монолит с явными границами; подход 3 хорош для спайка, а не для каталога, который будет расти.

## 7. Схема данных (`supabase/migrations/0007_catalog.sql`)

Типы:

```sql
create type public.seller_status  as enum ('pending', 'verified', 'suspended');
create type public.product_status as enum ('draft', 'published', 'archived');
create type public.diet_tag       as enum ('sugar_free', 'vegan', 'pp', 'lenten', 'gluten_free', 'diabetic');
```

`diet_tag` — enum, а не таблица-справочник: набор фиксирован продуктовым решением, добавление значения — одна строка миграции (`ALTER TYPE ... ADD VALUE`). Если появятся десятки меток и админский редактор — переедет в справочник.

```sql
create table public.sellers (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null unique references public.profiles(id) on delete cascade,
  city_id      uuid not null references public.cities(id),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  display_name text not null check (char_length(display_name) between 2 and 80),
  about        text check (about is null or char_length(about) <= 2000),
  status       public.seller_status not null default 'pending',
  verified_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint sellers_verified_at_required check (status <> 'verified' or verified_at is not null)
);

create index sellers_city_verified_idx on public.sellers (city_id) where status = 'verified';
```

Один кондитер = один профиль (`profile_id` уникален); витрина без `verified_at` не может быть `verified` — это ловит ошибку «поставили статус, забыли дату».

```sql
create table public.products (
  id             uuid primary key default gen_random_uuid(),
  seller_id      uuid not null references public.sellers(id) on delete cascade,
  slug           text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title          text not null check (char_length(title) between 2 and 120),
  description    text not null check (char_length(description) between 20 and 2000),
  price_kopecks  bigint not null check (price_kopecks > 0),
  currency       text not null default 'RUB' check (currency ~ '^[A-Z]{3}$'),
  weight_grams   integer check (weight_grams is null or weight_grams > 0),
  portions       integer check (portions is null or portions > 0),
  lead_time_hours smallint not null default 24 check (lead_time_hours between 0 and 720),
  diet_tags      public.diet_tag[] not null default '{}',
  status         public.product_status not null default 'draft',
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (seller_id, slug),
  constraint products_published_at_required check (status <> 'published' or published_at is not null)
);

create index products_catalog_idx on public.products (published_at desc) where status = 'published';
create index products_seller_idx  on public.products (seller_id) where status = 'published';
create index products_diet_tags_idx on public.products using gin (diet_tags) where status = 'published';
```

Деньги — целые копейки в `bigint` плюс код валюты. Причина: платёжные API оперируют минорными единицами, и `numeric` с плавающим масштабом всё равно пришлось бы приводить. Тип `money` в Postgres не используется (правило из `AGENTS.md` про адаптеры и требование точности).

```sql
create table public.product_photos (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique check (storage_path ~ '^products/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpe?g|png|webp)$'),
  alt          text not null check (char_length(alt) between 1 and 200),
  position     smallint not null default 0 check (position between 0 and 9),  -- максимум 10 фото
  created_at   timestamptz not null default now(),
  constraint product_photos_position_unique unique (product_id, position) deferrable initially deferred
);

create index product_photos_product_idx on public.product_photos (product_id, position);
```

`deferrable initially deferred` нужен, чтобы менять порядок фото одной транзакцией без конфликта уникальности. Расширение строго `jpeg/png/webp`: SVG в загрузку не попадает (и это же снимает вектор атаки из недавнего advisory Next на Image Optimization).

**RLS.** Все три таблицы: `enable row level security` в той же миграции; читающим ролям выдаётся ровно `select`, пишущих политик нет вообще — записи идут через service role.

```sql
alter table public.sellers enable row level security;          -- и так для всех трёх
grant select on public.sellers, public.products, public.product_photos to anon, authenticated;

create policy "Verified sellers are public" on public.sellers
  for select to anon, authenticated using (status = 'verified');

create policy "Published products of verified sellers are public" on public.products
  for select to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.sellers s
      where s.id = seller_id and s.status = 'verified'
    )
  );

create policy "Photos of published products are public" on public.product_photos
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      join public.sellers s on s.id = p.seller_id
      where p.id = product_id
        and p.status = 'published' and s.status = 'verified'
    )
  );
```

Существующий тест `src/lib/supabase/migrations.test.ts` покроет новую миграцию автоматически: RLS на каждой таблице, политика на таблицу, запрет `using (true)`, отсутствие пишущих политик у клиента. Список «пользовательских» таблиц в тесте не расширяется: `sellers`/`products` публичны по замыслу, а не по владельцу.

**Storage.** Бакет `product-photos`: публичное чтение, запись только service role, допустимые MIME — `image/jpeg`, `image/png`, `image/webp`, лимит 5 МБ. Создаётся SQL-инсертом в `storage.buckets` плюс одна политика `select` на `storage.objects` в той же миграции.

Путь файла — `products/{product_id}/{file_uuid}.{ext}`: каталог по изделию (удобно удалять пачкой), имя файла — отдельный UUID, чтобы путь нельзя было угадать и подставить чужой файл. Пишущих политик для `storage.objects` нет вообще: service role обходит RLS, а клиент туда не пишет — загрузка появится вместе с CRUD кондитера.

## 8. Домен и фича

```
src/domain/catalog/
  money.ts        Money = { amountKopecks: number; currency: Currency }; formatKopecks, parseKopecks
  seller.ts       SellerSummary = { id, slug, displayName, cityId }
  product.ts      ProductPhoto, CatalogProduct, CatalogFilter (только published)
src/features/catalog/
  index.ts                    публичный API: getCatalogPage(), типы
  lib/repository.ts           "server-only"; select через @/lib/supabase/server
  lib/map.ts                  ProductRow -> CatalogProduct, отбрасывает невалидные строки
  lib/diet-tags.ts            "sugar_free" -> "Без сахара"
  lib/map.test.ts
  lib/diet-tags.test.ts
```

- Домен не импортирует ничего внешнего (правило `domain` в `eslint.config.mjs`), поэтому `Money` и форматирование тестируются без Supabase.
- `repository.ts` запрашивает `products` с вложенным `sellers!inner(...)` и `product_photos(...)`, сортировка `published_at desc`, страница через `paginationSchema` (по умолчанию 20, максимум 100); нечисловой или отрицательный `page` из `searchParams` приводится к первой странице, а не передаётся в `.range()`.
- RLS — единственный механизм фильтрации; в запросе не дублируются проверки статуса, иначе правило живёт в двух местах и расходится.
- `map.ts` — единственное место, где строка БД превращается в домен; тест покрывает отсутствие фото у изделия, `null` в необязательных полях, неожиданный `status` и цену за пределами `Number.MAX_SAFE_INTEGER` (такая строка отбрасывается, а не превращается в `NaN`).
- `src/app/catalog/page.tsx` становится серверным компонентом: `await getCatalogPage({ page })`, сетка карточек (название, кондитер, цена, метки), сохранённая пустая плашка, когда данных нет. Интерактивные фильтры не подключаются, метки пока только отображаются.
- `next.config.ts`: `images.remotePatterns` для домена Supabase Storage; фото — `next/image` с фиксированными размерами.

## 9. Вход на сервере

```
src/features/auth/
  index.ts
  actions.ts                 "use server": requestOtp, verifyOtp
  lib/otp-policy.ts          чистая политика лимитов (без Next и без Supabase)
  lib/otp-policy.test.ts
```

- `action`-функции принимают `FormData`, валидируют `phoneSchema`/`otpSchema` из `@/lib/validations`, вызывают `createClient()` из `@/lib/supabase/server` (`signInWithOtp` / `verifyOtp`), пишут `writeAuditLog` с `auth.otp_requested` и `auth.login` (действия уже объявлены в `src/lib/audit.ts:6-11`).
- Лимиты через существующий `limit()` (`src/lib/rate-limit.ts:100`), ключи: `otp:request:ip:${ip}` — 3 за 10 минут, `otp:request:phone:${phone}` — 3 за час, `otp:verify:phone:${phone}` — 5 за 10 минут. IP берётся через `getRequestIp()`.
- Вся логика решения вынесена в `otp-policy.ts`: функция принимает `{ phone, ip }` и инжектированную функцию лимитера, возвращает `{ allowed: false, reason: "ip" | "phone", retryAfterSeconds }`. Тест не требует ни Redis, ни Next.
- `src/app/login/page.tsx` перестаёт импортировать `@/lib/supabase/client` и вызывает экшены через `useActionState`; экшены возвращают только сериализуемое состояние `{ step, error }`, никаких секретов и клиентов наружу. Проверка кода — `type: "sms"`. Тексты ошибок остаются прежними по смыслу, добавляется «Слишком много попыток, попробуйте позже».
- Провайдер SMS (Twilio/Vonage/MessageBird) настраивается в проекте Supabase, а не в коде — это и есть адаптер. Код от вендора не зависит.

## 10. Типы БД

`src/types/database.ts`: добавить `sellers`, `products`, `product_photos` и enum-ы `seller_status`, `product_status`, `diet_tag` (и в `Enums`/`Constants`). Файл ручной, поэтому правится тем же коммитом, что и миграция — иначе `tsc` увидит таблицы, которых нет в типах, или наоборот.

## 11. Тесты

| Что | Файл | Проверяет |
| --- | --- | --- |
| Инварианты SQL | `src/lib/supabase/migrations.test.ts` | RLS, политика на таблицу, нет `using (true)`, нет пишущих политик у клиента |
| Деньги | `src/domain/catalog/money.test.ts` | копейки → строка, отказ на отрицательных и нецелых |
| Маппер | `src/features/catalog/lib/map.test.ts` | пропуск невалидных строк, отсутствие фото, порядок фото |
| Метки | `src/features/catalog/lib/diet-tags.test.ts` | все значения enum имеют подпись, неизвестное значение не ломает рендер |
| Политика OTP | `src/features/auth/lib/otp-policy.test.ts` | лимит по IP и по телефону независим, окно истекает, отказ не тратит квоту дважды |

Проверка поведения RLS на живой базе в этот шаг не входит: локального Supabase нет. Это записано в `docs/VERIFICATION.md` как непокрытое.

## 12. Порядок работ (по коммитам)

1. `feat(db): add sellers, products and product photos with rls` — миграция, `src/types/database.ts`, прогон `pnpm verify` (тест миграций должен остаться зелёным).
2. `feat(catalog): read published products from postgres` — домен, фича, маппер, страница, `next.config.ts`.
3. `feat(auth): move phone otp to server actions with rate limits` — экшены, политика, страница входа.
4. `docs: describe catalog data model` — строка в `docs/VERIFICATION.md` о снятии «не покрыто» и ссылка из `docs/README.md`.

## 13. Риски

- **Миграция не проверена на живой базе.** Статические тесты ловят структуру, но не синтаксис применения и не поведение политик. Смягчение: SQL пишется в стиле существующих миграций, применение — отдельным шагом с проверкой `select` под `anon`.
- **`storage.buckets` инсерт** требует прав на схему `storage`; если в проекте это запрещено, бакет создаётся через дашборд, а миграция только описывает политики.
- **`next/image` и домен Storage**: неверный `remotePatterns` даст 400 на превью, поэтому сборка проверяется локально.
- **Лимиты при отсутствии Upstash** работают в памяти процесса: на Vercel это значит «лимит на инстанс». Для Phase 1 приемлемо, но в `docs/VERIFICATION.md` фиксируется как известное ограничение.
- **Ручные типы БД** расходятся с реальной схемой при следующем изменении таблиц; снижается тем, что миграция и типы правятся в одном коммите.

## 14. Что осталось строителю

- Точные тексты карточек и подписи меток — дизайн-решения, берутся из `docs/BRAND.md` при вёрстке.
- Как заводить первых кондитеров: SQL-скрипт или ручной инсерт через service role — решается на этапе эксплуатации, интерфейса в этом шаге нет.
- Нужен ли `city_id` в фильтре каталога уже сейчас (на старте один город) — если нет, страница читает все опубликованные изделия и это осознанное упрощение.
