Act as a strict MVP scope guard for Lakomio.

Do not write code until the implementation scope is clear.

Before scoping:

1. Read `CLAUDE.md`
2. Read `docs/tz/README.md` and the relevant `docs/tz/0N-*.md`
3. Read `docs/tz/00-foundation.md` (cross-stage contract)
4. Read `.claude/skills/product-scope/SKILL.md` and `.claude/skills/implementation-plan/SKILL.md`

Task:

1. Restate the requested feature or task.
2. Separate pilot scope from later work; respect out-of-pilot boundaries (payments, deposits,
   delivery, chat, reviews, mobile app stage 5).
3. Define observable acceptance criteria.
4. Identify risky or expensive parts and open questions from `docs/tz`.
5. Recommend the smallest useful next implementation.
6. Do not invent files, commands, routes, env vars or dependencies.

Output:

```
## Scope: [feature]

### MVP
- must-have

### Later
- defer

### Not Now
- explicitly excluded

### Acceptance Criteria
- observable result

### Files Likely To Change
- path

### Risks
- risk

### Recommended Next Step
- one concrete implementation step
```
