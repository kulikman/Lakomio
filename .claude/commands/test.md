# Command: /project:test

Пишет или запускает тесты для указанной области.

## Использование

```
/project:test src/features/admin/lib/presentation.ts   # unit-тесты для файла
/project:test admin                                    # тесты для feature
/project:test sql                                       # SQL-тесты tests/db/*.sql
```

## Процесс

1. Читает `.claude/agents/tester.md`
2. Анализирует код и определяет критичные пути
3. Пишет тесты: happy path + edge cases + error cases
4. Для SQL/Chrome-сценариев — добавляет проверки в `tests/db/*.sql` или `scripts/smoke-*.mjs`

## Output

```
## Tests: [scope]

**Написано тестов:** X
**Покрытые сценарии:**
- [сценарий 1]
- [сценарий 2]

**Не покрыто (и почему):**
- [сценарий] — [причина]
```
