# Skill: /launch

## Trigger
`/launch [release, deploy, go-live, production readiness request]`

## Purpose
Prepare the Lakomio pilot for launch without missing release blockers.

## Use when

- preparing a production release
- checking readiness before a public launch
- validating phone auth, RLS/roles, legal drafts, Russian deployment and checks
- deciding whether a build is safe to ship

## Process

1. Read `AGENTS.md`
2. Read `CLAUDE.md`
3. Read `package.json`
4. Read `docs/tz/README.md`, `docs/PILOT_SPEC.md`, `docs/RU_DEPLOYMENT.md`
5. Inspect auth, RLS/roles, catalog, cabinets, admin, legal, SEO, headers and env files
6. Run available checks (`pnpm verify`, `pnpm build`, `pnpm test:smoke`,
   `node scripts/smoke-workshop.mjs`) before saying the project is ready

## Output

```
## Launch Readiness

### Ready
- item

### Blockers
- item and fix

### Warnings
- item and follow-up

### Checks
- command: result

### Verdict
Ready / Not ready
```

## Guardrails

- never claim launch readiness without running relevant checks
- never skip env, auth/OTP, RLS/roles, migrations or Russian deployment checks
- keep deferred launch work explicit (legal texts, support contact, real SMS, T-03/T-05/T-06/
  T-08/T-09/T-10/T-26, payments/push outside the pilot)
- do not invent integrations, email/Resend, Edge Functions or dashboards
