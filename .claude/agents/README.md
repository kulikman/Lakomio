# Lakomio Agents

Система специализированных агентов для разработки и контроля качества Lakomio.

## Как запускать

В Claude Code используй `/project:agent`:

```
/project:agent orchestrator "добавь фильтр по дате в модерацию контента"
/project:agent coder "реализуй RPC и форму по docs/tz/04-admin.md"
/project:agent reviewer "проверь src/features/admin/"
/project:agent architect "спроектируй RPC и RLS для нового раздела"
/project:agent tester "напиши SQL-тест для нового RPC"
/project:agent security "аудит RLS и доступа в /admin"
```

## Агенты

| Агент | Роль | Читает rules/ |
|-------|------|---------------|
| `orchestrator` | Декомпозирует задачу, делегирует агентам | все |
| `coder` | Пишет feature-код | code-style, architecture, business-context |
| `reviewer` | Code review | code-style, security, architecture |
| `architect` | Проектирует схемы, RPC и UI | architecture, business-context |
| `tester` | Пишет unit/SQL/smoke-тесты | testing, business-context |
| `security` | Аудит безопасности | security |

## Принципы

1. **Один агент — одна ответственность.** Coder не делает review, reviewer не пишет код.
2. **Оркестратор — точка входа** для сложных задач. Для простых — вызывай агента напрямую.
3. **Агенты читают rules/ и docs/tz** перед работой — не повторяй правила в задаче.
4. **Фиксируй подтверждённые факты** в `docs/tz/*`, `docs/VERIFICATION.md` или
   `docs/PILOT_SPEC.md`; отдельной `.claude/memory/` в репозитории нет.
