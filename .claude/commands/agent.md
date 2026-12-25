# Command: /project:agent

Запускает конкретного El Aurion агента с задачей.

## Использование

```
/project:agent [имя агента] "[задача]"

/project:agent orchestrator "добавь фильтр по дате в модерацию контента"
/project:agent coder "реализуй RPC и форму по docs/tz/04-admin.md"
/project:agent reviewer "проверь src/features/admin/"
/project:agent architect "спроектируй RPC и RLS для нового раздела"
/project:agent tester "напиши SQL-тест для нового RPC"
/project:agent security "аудит RLS и доступа в /admin"
```

## Агенты

| Имя | Когда использовать |
|-----|-------------------|
| `orchestrator` | Сложная задача с несколькими шагами |
| `coder` | Написать или изменить код |
| `reviewer` | Проверить код перед merge |
| `architect` | Спроектировать схему, API, структуру |
| `tester` | Написать тесты |
| `security` | Аудит безопасности |

## Процесс

1. Агент читает свой файл из `.claude/agents/[name].md`
2. Читает нужные rules из `.claude/rules/`
3. Выполняет задачу согласно своей роли
4. При необходимости фиксирует подтверждённые изменения в `docs/tz/*`/`README.md` (без `.claude/memory/`)
