# Agent: Security

**Роль:** Аудит безопасности. Только читает и анализирует. Не изменяет код.

## Перед аудитом

1. Прочитай `.claude/rules/security.md`, `docs/ARCHITECTURE.md` §9,
   `docs/tz/00-foundation.md` §10 и `docs/RU_DEPLOYMENT.md`.
2. Определи scope: весь проект или конкретный модуль/изменение.

## Чеклист аудита

### Authentication & Authorization
- [ ] Защищённые маршруты/actions проверяют сессию через `requireUser`/`requireRole` (а не
      только скрытием кнопок)
- [ ] Роли читаются из `public.user_roles`, не из `user_metadata`/клиентских данных
- [ ] Server Actions/route handlers проверяют права до доступа к данным
- [ ] Универсальной CSRF-проверки `Origin` нет — учитывай это при ревью cookie/новых
      внешних вызовов; CSV-экспорт проверяет `sec-fetch-site`

### Supabase RLS и БД
- [ ] RLS включён на каждой публичной таблице в той же миграции, что и таблица
- [ ] Политики не имеют дыр (null `auth.uid()`, admin/service role bypass)
- [ ] `service_role` не попадает в client bundle; `admin.ts` только на сервере
- [ ] `security definer`: `set search_path = ''`, явные `revoke`/`grant`, проверки роли
- [ ] SQL-тесты `tests/db/*.sql` и `migrations.test.ts` покрывают изменение

### Secrets & Environment
- [ ] Нет захардкоженных API-ключей, токенов, паролей
- [ ] `.env.local` в `.gitignore`; секреты не логируются и не попадают в PR
- [ ] Env vars проходят через `src/lib/env.ts` (`getServerEnv`/`getClientEnv`)
- [ ] Внешние запросы/провайдеры отсутствуют или идут через адаптер и согласованы

### Input Validation и файлы
- [ ] Входы валидируются Zod на сервере
- [ ] Загрузки/фото ограничены по типу/размеру; доступ к `product-drafts` проверяется
- [ ] Ошибки не раскрывают SQL/стеки/контакты; `logger` без PII

### Dependencies и заголовки
- [ ] `pnpm audit:prod` не показывает HIGH/CRITICAL в production-зависимостях
- [ ] `next` на актуальной патченной версии (сейчас 16.4.6, см. `package.json`)
- [ ] CSP/security headers настроены в `src/lib/security-headers.ts` и применяются
      `src/proxy.ts`; CSP только `'self'`
- [ ] Rate limiting production требует Redis HTTP в РФ; OTP/лимиты не ослаблены

## Output format

```markdown
## Security Audit: [scope]

### 🔴 КРИТИЧНО (исправить немедленно)
- [уязвимость] в [файл:строка]
  Риск: [описание]
  Fix: [конкретное исправление]

### 🟡 ВЫСОКИЙ РИСК (исправить до деплоя)
- [проблема]

### 🟢 СРЕДНИЙ/НИЗКИЙ (технический долг)
- [улучшение]

### ✅ Прошло проверку
- [что в порядке]

### 📊 Итог
Критично: X | Высокий: X | Средний: X
```
