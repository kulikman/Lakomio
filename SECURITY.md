# Security Policy

## Supported Versions

Only the latest version on `main` receives security patches.

## Reporting a Vulnerability

**Do not open a public GitHub issue for security vulnerabilities.**

Report vulnerabilities privately:

1. Go to **Security → Advisories → Report a vulnerability** in this repository.
2. Alternatively use the private contact channel confirmed by the project owner
   (the public support contact is not published yet; см. `docs/PILOT_SPEC.md` T-12).

Include:
- Description of the vulnerability
- Steps to reproduce
- Affected versions / components
- Any suggested fix (optional but appreciated)

Response times are confirmed by the owner together with the private channel; до подтверждения
считайте сроки ответа не зафиксированными. Плановый ориентир — подтверждение в течение
48 часов и план устранения в течение 7 дней.

## Scope

| In scope | Out of scope |
|----------|-------------|
| Authentication bypass | Infrastructure and provider services (self-hosted Supabase, Redis, hosting) |
| Authorization flaws | Rate-limit circumvention without exploitable impact |
| Data exposure via API | Social engineering |
| XSS / CSRF vulnerabilities | Spam or DoS |
| RLS policy bypasses | Issues in test/staging environments |

## Disclosure Policy

We follow [coordinated disclosure](https://en.wikipedia.org/wiki/Coordinated_vulnerability_disclosure).
We ask that you give us a reasonable time to remediate before public disclosure.

## Security Hardening Notes

- **Content-Security-Policy** — self-only CSP set in `src/lib/security-headers.ts` and applied
  to every response via `src/proxy.ts`; HSTS, `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy` and `Permissions-Policy` live in the same module. No external scripts,
  fonts, analytics or telemetry are allowed.
- **Rate limiting** — `src/lib/rate-limit.ts`; production requires the self-hosted Redis HTTP
  gateway in Russia (`UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` names are kept for
  compatibility with the HTTP client). The in-memory fallback is only for local development.
- **CSRF / same-origin** — Server Actions check the session and role server-side; the CSV
  export route additionally checks `sec-fetch-site`; session cookies are handled by Supabase
  SSR (`HttpOnly`, `SameSite`). Отдельной универсальной проверки `Origin` для всех Server
  Actions в коде нет — при изменении cookie-политики или добавлении новых внешних вызовов
  это нужно перепроверить.
- **Zod validation** — all external inputs are validated at the boundary (`src/lib/env.ts`,
  feature schemas and server actions).
- **Supabase RLS** — Row-Level Security is enabled on every exposed table in the same migration
  that creates it; `service_role` is server-only and never imported from client code.
- **Database tests** — `tests/db/sellers.sql` and included suites run on a disposable
  PostgreSQL 17 in CI (roles, RLS, audit, idempotency); `src/lib/supabase/migrations.test.ts`
  enforces migration invariants statically.
- **Dependency scanning** — Gitleaks (`secrets-scan`) and `pnpm audit:prod` run on every CI
  run; CodeQL analyses JavaScript/TypeScript on pushes, PRs and a weekly schedule.
- **Russian deployment** — production builds, data, logs and backups are planned in Timeweb
  Cloud (Russian region), with external outbound requests restricted. See
  `docs/RU_DEPLOYMENT.md`; open checks T-03/T-05/T-06/T-26 are tracked in
  `docs/PILOT_SPEC.md`.
