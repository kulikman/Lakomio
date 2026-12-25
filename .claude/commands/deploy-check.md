# Command: /project:deploy-check

Финальная проверка перед выпуском в production.

## Использование

```
/project:deploy-check
```

## Чеклист

### Code Quality
- [ ] `pnpm typecheck` — TypeScript без ошибок
- [ ] `pnpm lint` — ESLint чист (включая границы фич)
- [ ] `pnpm format:check` — Prettier чист
- [ ] `pnpm test` — все тесты зелёные
- [ ] `pnpm verify` — lint → typecheck → format:check → knip → test → audit:prod
- [ ] `pnpm build` — сборка успешна
- [ ] `pnpm test:smoke` и `node scripts/smoke-workshop.mjs` — успешны

### Security
- [ ] `pnpm audit:prod` — нет HIGH/CRITICAL в production-зависимостях
- [ ] Нет захардкоженных секретов (`git grep -r "service_role\|sk_live"`)
- [ ] RLS включён на всех production-таблицах; SQL-тесты CI зелёные
- [ ] `.env.local` не закоммичен; `src/lib/env.ts` и `.env.example` согласованы
- [ ] CSP/заголовки проверены (`src/lib/security-headers.ts`, `src/proxy.ts`)

### Environment и РФ-размещение
- [ ] Все required env vars настроены в целевом окружении (не в Vercel — размещение в РФ,
      см. `docs/RU_DEPLOYMENT.md`)
- [ ] `NEXT_PUBLIC_APP_URL` указывает на production-домен; `robots.txt`/`sitemap.xml`/canonical
      проверены на тестовом домене
- [ ] `public/llms.txt` отражает актуальные публичные разделы
- [ ] Миграции `0001`–`0019` применены после резервной копии; история сверена (T-26)
- [ ] Открытые пункты T-03/T-05/T-06/T-08/T-09/T-10 решены или явно отражены в отчёте

### UX
- [ ] 404 (`not-found.tsx`), error boundary, loading и global-error работают
- [ ] Мобильная адаптивность (360–375 px) проверена
- [ ] Клавиатура/фокус/контраст проверены на изменённых экранах
- [ ] Правовые страницы доступны и совпадают по версии с `CURRENT_LEGAL_VERSION`

## Output

```
## Deploy Check: [дата]

### ✅ Готово к деплою
### ❌ Блокирует деплой (исправить обязательно)
### ⚠️ Рекомендуется исправить
```
