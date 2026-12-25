# Закрытие Phase 1 — план реализации

> **Исторический документ (13.12.2026).** План/дизайн сохранён для прослеживаемости; часть
> утверждений о состоянии репозитория устарела (например, «локального стека нет»,
> «supabase/config.toml отсутствует», объём этапа). Актуальное состояние — [README.md](../../../README.md)
> и [docs/tz/README.md](../../tz/README.md); миграции — `0001`–`0019`.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Появляются роли в продукте: кондитер подаёт заявку, модератор её подтверждает и выдаёт роль `seller`; админка закрыта; согласие фиксируется при первом входе.

**Architecture:** Пользовательские записи идут под RLS (`auth.uid()`), привилегированные действия — серверные экшены после `requireRole()` через service-role клиент с аудитом. Заявка кондитера живёт в `public.sellers` со статусом `pending`, поэтому публичный каталог её не видит по уже существующей политике.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Zod 4, Supabase Postgres/Auth, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-12-13-phase1-closure-design.md`

## Вне этого плана

- CRUD изделий, фото, витрина (Этап 2). Заказы, оплата, доставка. Отзывы.
- Юридические тексты согласия — плейсхолдер, текст даёт Антон.
- Применение миграций в облаке, Upstash, деплой — после получения доступов.

## Global Constraints

- Две миграции: `0008_seller_verification.sql` (значение enum + колонки), `0009_seller_application_policies.sql` (политики). `ALTER TYPE ... ADD VALUE` не используется в одной транзакции с политикой, которая на него ссылается.
- Новые политики — только `select`/`insert`/`update` владельца и `select` для публики; пишущих политик на `user_roles` не появляется.
- `with check (status = 'pending')` в политике обновления — единственный барьер против самоподтверждения.
- Роли проверяются в серверных страницах (`requireRole`), не в `src/proxy.ts`.
- Привилегированные действия: `requireRole(['admin','moderator'])` → `createAdminClient()` → `writeAuditLog`.
- Версия документов согласия: `CURRENT_LEGAL_VERSION = "2026-12-13"`, типы `terms` и `personal_data`.
- Новые маршруты `/consent` и `/seller/cabinet` не добавляются в `routes`/`ROUTES`: они не публичные, не вложенные и не в навигации.
- Коммиты — Conventional Commits, `subject` в нижнем регистре. Перед каждым коммитом `pnpm verify` с кодом `0`.

## Review Focus

1. **Покупатель с валидной сессией открывает `/admin`** — получает 404 и ни строки данных, а не редирект на логин и не пустую таблицу.
2. **Владелец заявки пытается подтвердить себя сам** (`update sellers set status='verified'`) — операция отбивается политикой, роль не появляется.
3. **Повторная верификация уже подтверждённого** — ничего не ломается, роль не дублируется (PK `user_id, role`).
4. **Согласие**: после принятия повторный вход идёт в каталог; при смене версии документа согласие спрашивается снова.
5. **Кривая заявка** (пустое имя, плохой slug, чужой/несуществующий `city_id`) — понятная ошибка в форме, запись не создаётся.

---

### Task 1: Миграции заявки кондитера и типы БД

**Files:**
- Create: `supabase/migrations/0008_seller_verification.sql`, `supabase/migrations/0009_seller_application_policies.sql`
- Modify: `src/types/database.ts`
- Test: `src/lib/supabase/migrations.test.ts`

**Interfaces:**
- Produces: статус `'rejected'` в `seller_status`, колонки `reviewed_by`/`reviewed_at`/`moderator_comment`/`applied_at` в `Tables<"sellers">`, три политики владельца на `public.sellers`.

- [ ] **Step 1: Write the failing test**

Добавить в `src/lib/supabase/migrations.test.ts`:

```ts
it("даёт кондитеру подать заявку и не даёт подтвердить себя", () => {
  expect(migrations.some(({ sql }) => sql.includes("add value if not exists 'rejected'"))).toBe(true);

  const sellerPolicies = policies.filter((policy) => policy.table === "sellers" && isClientRole(policy));
  expect(sellerPolicies.map((policy) => policy.command).sort()).toEqual([
    "insert",
    "select",
    "select",
    "update",
  ]);

  for (const policy of sellerPolicies.filter((entry) => entry.command !== "select")) {
    expect(policy.body).toContain("auth.uid()");
    expect(policy.body).toContain("status = 'pending'");
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/lib/supabase/migrations.test.ts -t "подать заявку"`
Expected: FAIL — `expected false to be true` (нет `rejected`)

- [ ] **Step 3: Write both migrations**

`0008_seller_verification.sql` — ровно как в спеке §6: `alter type ... add value if not exists 'rejected'` и четыре `add column if not exists` с теми же типами и `check (char_length(moderator_comment) <= 1000)`.

`0009_seller_application_policies.sql` — три политики из спеки §6 с именами `Owners read own seller`, `Owners apply as seller`, `Owners edit own seller while pending`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/lib/supabase/migrations.test.ts`
Expected: PASS, 11 тестов

- [ ] **Step 5: Update the table types**

В `src/types/database.ts`: `SellerStatus` дополняется `"rejected"`, в `sellers` Row/Insert/Update добавляются `reviewed_by: string | null`, `reviewed_at: string | null`, `moderator_comment: string | null`, `applied_at: string`; в `Constants.public.Enums.seller_status` добавляется `"rejected"`.

- [ ] **Step 6: Verify and commit**

Run: `pnpm verify`
Expected: код `0`

```bash
git add supabase/migrations/0008_seller_verification.sql supabase/migrations/0009_seller_application_policies.sql src/types/database.ts src/lib/supabase/migrations.test.ts
git commit -m "feat(db): add seller verification columns and application policies"
```

---

### Task 2: Гейт ролей и закрытый админ-контур

**Files:**
- Create: `src/lib/auth/roles.ts`
- Test: `src/lib/auth/roles.test.ts`
- Modify: `src/app/admin/page.tsx`

**Interfaces:**
- Consumes: `AppRole`, `Tables<"user_roles">` из `@/types/database`; `createClient` из `@/lib/supabase/server`; `routes` из `@/config/routes`.
- Produces: `resolveRoleGate(roles: readonly AppRole[], allowed: readonly AppRole[]): "ok" | "login" | "forbidden"`, `getCurrentRoles(): Promise<AppRole[]>`, `requireUser(): Promise<{ id: string; roles: AppRole[] }>`, `requireRole(allowed: readonly AppRole[]): Promise<{ id: string; roles: AppRole[] }>`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { resolveRoleGate } from "./roles";

describe("resolveRoleGate", () => {
  it("отправляет анонима на вход", () => {
    expect(resolveRoleGate([], ["admin"])).toBe("login");
  });

  it("запрещает чужую роль", () => {
    expect(resolveRoleGate(["buyer"], ["admin", "moderator"])).toBe("forbidden");
  });

  it("пропускает при совпадении любой из ролей", () => {
    expect(resolveRoleGate(["buyer", "moderator"], ["admin", "moderator"])).toBe("ok");
  });

  it("пропускает любую роль, если список пуст", () => {
    expect(resolveRoleGate(["buyer"], [])).toBe("ok");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/lib/auth/roles.test.ts`
Expected: FAIL — cannot resolve `./roles`

- [ ] **Step 3: Implement `roles.ts`**

`resolveRoleGate` — чистая функция (без импортов `server-only`), вынесена в тот же файл, но вызывается только из серверного кода. `getCurrentRoles` читает `user_roles` через `createClient()` и `auth.getUser()`; `requireUser` при отсутствии пользователя делает `redirect(routes.login.href)`; `requireRole` при `"forbidden"` — `notFound()`, при `"login"` — `redirect`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/lib/auth/roles.test.ts`
Expected: PASS

- [ ] **Step 5: Close the admin page**

В `src/app/admin/page.tsx` первой строкой тела добавить `await requireRole(["admin", "moderator"])`; остальную разметку не менять (очередь появится в Task 5).

- [ ] **Step 6: Verify and commit**

Run: `pnpm verify`
Expected: код `0`

```bash
git add src/lib/auth src/app/admin/page.tsx
git commit -m "feat(auth): add role gate helper and close admin surface"
```

---

### Task 3: Согласие при первом входе

**Files:**
- Create: `src/features/consent/lib/document.ts`, `src/features/consent/lib/document.test.ts`, `src/features/consent/lib/repository.ts`, `src/features/consent/actions.ts`, `src/features/consent/index.ts`, `src/app/consent/page.tsx`
- Modify: `src/features/auth/actions.ts`

**Interfaces:**
- Consumes: `createClient` из `@/lib/supabase/server`, `writeAuditLog` из `@/lib/audit`, `Tables<"user_consents">`.
- Produces: `CONSENT_TYPES: readonly ["terms", "personal_data"]`, `type ConsentType`, `CURRENT_LEGAL_VERSION: string`, `missingConsents(accepted: readonly { consent_type: string; document_version: string }[], version?: string): ConsentType[]`, `getAcceptedConsents(userId: string)`, `acceptConsents(prev: ConsentState, formData: FormData): Promise<ConsentState>`.

- [ ] **Step 1: Write the failing test**

Покрыть: ничего не принято → `["terms", "personal_data"]`; принято всё текущей версии → `[]`; принято всё прошлой версии → весь список; один тип принят, второй нет → только недостающий.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/features/consent/lib/document.test.ts`
Expected: FAIL — cannot resolve `./document`

- [ ] **Step 3: Implement `document.ts` and `repository.ts`**

`missingConsents` возвращает типы, для которых нет строки с `document_version === version`. `getAcceptedConsents` — `select consent_type, document_version from user_consents where user_id = ...` (RLS ограничивает своими строками, фильтр по `user_id` оставить для читаемости).

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/features/consent/lib/document.test.ts`
Expected: PASS

- [ ] **Step 5: Implement the action and the page**

`acceptConsents(prev, formData)`: для каждого `CONSENT_TYPES` берёт из `formData` значение `consent:<type>`; если отмечены не все — возвращает `{ error: "Примите все документы, чтобы продолжить.", accepted: false }`; иначе `upsert` в `user_consents` (`onConflict: "user_id,consent_type,document_version"`, `ignoreDuplicates: true`), `writeAuditLog({ action: "consent.accepted", metadata: { version } })`, `revalidatePath("/consent")`, `redirect(routes.catalog.href)`.

`src/app/consent/page.tsx`: серверный компонент; `requireUser()`; если `missingConsents(next)` пуст — `redirect(routes.catalog.href)`; иначе форма с двумя чекбоксами, текстом-плейсхолдером «Документы на согласовании» и кнопкой; версия `CURRENT_LEGAL_VERSION` выводится мелким шрифтом.

- [ ] **Step 6: Add the gate to login**

В `src/features/auth/actions.ts` внутри `verifyOtp` после `getUser()`: если `missingConsents(await getAcceptedConsents(user.id))` не пуст — `redirect("/consent")` вместо каталога.

- [ ] **Step 7: Verify and commit**

Run: `pnpm verify`; затем `NEXT_PUBLIC_APP_URL=… pnpm build` с теми же плейсхолдерами, что в CI.
Expected: `0` и `0`

```bash
git add src/features/consent src/app/consent src/features/auth/actions.ts
git commit -m "feat(consent): capture legal consent on first login"
```

---

### Task 4: Заявка кондитера из кабинета

**Files:**
- Create: `src/features/seller/lib/schema.ts`, `src/features/seller/lib/schema.test.ts`, `src/features/seller/lib/repository.ts`, `src/features/seller/actions.ts`, `src/features/seller/index.ts`, `src/app/seller/cabinet/page.tsx`
- Modify: `src/config/routes.ts` (только если понадобится ссылка из кабинета — по умолчанию не трогать)

**Interfaces:**
- Consumes: `requireUser` (Task 2), `Tables<"sellers">`, `writeAuditLog`.
- Produces: `sellerApplicationSchema` (zod), `type SellerApplicationInput`, `getOwnApplication(): Promise<Tables<"sellers"> | null>`, `submitApplication(prev: ApplicationState, formData: FormData): Promise<ApplicationState>`.

- [ ] **Step 1: Write the failing test**

Покрыть схемой: валидный ввод; `display_name` из 1 символа; slug `Плохой Slug`; `about` длиннее 2000; `city_id` не uuid.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/features/seller/lib/schema.test.ts`
Expected: FAIL — cannot resolve `./schema`

- [ ] **Step 3: Implement `schema.ts`**

`display_name` 2..80, `slug` `/^[a-z0-9]+(-[a-z0-9]+)*$/` и 3..60, `about` опционален и ≤2000, `city_id` uuid. Сообщения об ошибках — по-русски, короткие.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/features/seller/lib/schema.test.ts`
Expected: PASS

- [ ] **Step 5: Implement repository, action and page**

`getOwnApplication()` — `select * from sellers where profile_id = <user.id>` c `maybeSingle()`.
`submitApplication` — `requireUser()`, валидация, `insert` через `createClient()` (RLS проверит владельца и `status='pending'`), при `error.code === "23505"` вернуть «Такая ссылка уже занята», при успехе `writeAuditLog({ action: "seller.verification_submitted", resource: "seller:<id>" })`, `revalidatePath("/seller/cabinet")`.
`src/app/seller/cabinet/page.tsx` — серверный: `requireUser()`, `getOwnApplication()`; три состояния (нет заявки → форма с полями `display_name`, `slug`, `about`, `city_id` (select из `cities where active`), `pending`/`rejected` → статус + `moderator_comment` + кнопка «Отправить снова», `verified` → «Витрина появится в следующем шаге».

- [ ] **Step 6: Verify and commit**

Run: `pnpm verify`; `pnpm build` с плейсхолдерами.
Expected: `0`; маршрут `/seller/cabinet` в списке

```bash
git add src/features/seller src/app/seller/cabinet
git commit -m "feat(seller): let a confectioner apply from the cabinet"
```

---

### Task 5: Модерация заявок и выдача роли

**Files:**
- Create: `src/features/admin/lib/transitions.ts`, `src/features/admin/lib/transitions.test.ts`, `src/features/admin/lib/repository.ts`, `src/features/admin/actions.ts`, `src/features/admin/index.ts`
- Modify: `src/app/admin/page.tsx`

**Interfaces:**
- Consumes: `requireRole`, `createAdminClient`, `writeAuditLog`, `tables` из Task 1.
- Produces: `decideVerification(current: SellerStatus, decision: "verify" | "reject"): "verified" | "rejected" | null`, `listPendingApplications(): Promise<ApplicationSummary[]>`, `verifySeller(sellerId: string, comment?: string): Promise<void>`, `rejectSeller(sellerId: string, comment: string): Promise<void>`.

- [ ] **Step 1: Write the failing test**

```ts
expect(decideVerification("pending", "verify")).toBe("verified");
expect(decideVerification("pending", "reject")).toBe("rejected");
expect(decideVerification("verified", "verify")).toBeNull();
expect(decideVerification("rejected", "reject")).toBeNull();
expect(decideVerification("suspended", "verify")).toBeNull();
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/features/admin/lib/transitions.test.ts`
Expected: FAIL — cannot resolve `./transitions`

- [ ] **Step 3: Implement `transitions.ts` and `repository.ts`**

`decideVerification` — переход только из `pending`; всё остальное `null` (повторная модерация — no-op). `listPendingApplications` — `createAdminClient()`, `select id, display_name, slug, about, applied_at, moderator_comment, profile_id from sellers where status = 'pending' order by applied_at`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/features/admin/lib/transitions.test.ts`
Expected: PASS

- [ ] **Step 5: Implement actions**

`verifySeller`/`rejectSeller`: `requireRole(["admin","moderator"])` → читает текущий статус через admin-клиент → `decideVerification`; `null` → тихий выход; иначе `update` (`status`, `verified_at` при подтверждении, `reviewed_by`, `reviewed_at`, `moderator_comment`), при подтверждении `upsert` в `user_roles` (`onConflict: "user_id,role"`, `ignoreDuplicates: true`), затем `writeAuditLog` `seller.verification_reviewed` и (только при подтверждении) `role.granted`; `revalidatePath("/admin")`. Отказ без комментария → возврат ошибки «Опишите причину отказа».

- [ ] **Step 6: Render the queue**

В `src/app/admin/page.tsx`: после `requireRole` получить `listPendingApplications()`; пустая очередь → «Заявок нет»; иначе таблица с кнопками «Подтвердить» и «Отклонить» (форма с `sellerId` и `comment`), каждая — серверный экшен.

- [ ] **Step 7: Verify and commit**

Run: `pnpm verify`; `pnpm build` с плейсхолдерами.
Expected: `0`; `0`

```bash
git add src/features/admin src/app/admin/page.tsx
git commit -m "feat(admin): review seller applications and grant the seller role"
```

---

### Task 6: Документация и локальная проверка RLS

**Files:**
- Modify: `docs/VERIFICATION.md`

**Interfaces:**
- Consumes: ничего. Produces: ничего.

- [ ] **Step 1: Run the migrations locally**

```bash
supabase start
supabase migration up --local
```
Expected: `Applying migration 0008... 0009...`, затем `Local database is up to date.`

- [ ] **Step 2: Verify RLS by hand**

Под `anon` заявки не видны; под владельцем (`set role authenticated` + `request.jwt.claims`) видна только своя; `update sellers set status='verified'` от владельца → `new row violates row-level security policy`. Результаты вписать в `docs/VERIFICATION.md` §7.

- [ ] **Step 3: Update the docs**

В `docs/VERIFICATION.md`: в §7 отметить, что заявки и роли проверены локально; в §8 добавить пункт «включить проверку ролей в hosted-проекте: первая учётка администратора заводится вручную через service role».

- [ ] **Step 4: Verify and commit**

Run: `pnpm verify`
Expected: код `0`

```bash
git add docs/VERIFICATION.md
git commit -m "docs: describe phase 1 closure and admin bootstrap"
```
