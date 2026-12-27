#!/usr/bin/env bash
# Run only inside a disposable, isolated Beget CI machine. No deploy credentials.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if [[ ${LAKOMIO_CI_LOCATION:-} != beget-ru || -n ${GITHUB_ACTIONS:-} || -n ${VERCEL:-} ]]; then
  echo 'CI разрешён только на проверенном узле Beget в РФ' >&2
  exit 2
fi
if [[ -n ${SUPABASE_SERVICE_ROLE_KEY:-} || -n ${DATABASE_URL:-} || -f .env || -f .env.local ]]; then
  echo 'Ожидается чистое тестовое окружение' >&2
  exit 2
fi
export NEXT_TELEMETRY_DISABLED=1 HUSKY=0 CI=true
export NEXT_PUBLIC_APP_URL=http://127.0.0.1:34271
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=local-demo
case "${1:-}" in
  quality|build|dependency-audit)
    pnpm install --offline --frozen-lockfile
    case "$1" in
      quality) pnpm verify:offline ;;
      dependency-audit) pnpm audit:ru ;;
      build)
        pnpm build
        pnpm test:smoke
        # These fixtures share one loopback port and must run sequentially.
        node scripts/smoke-site.mjs
        node scripts/smoke-buyer.mjs
        node scripts/smoke-workshop.mjs
        node scripts/smoke-admin.mjs
        ;;
    esac
    ;;
  database)
    # Fresh isolated PostgreSQL 17, never staging or production.
    export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=lakomio_test
    unset PGSERVICE PGHOSTADDR
    psql -X -v ON_ERROR_STOP=1 -f tests/db/bootstrap.sql
    for migration in supabase/migrations/*.sql; do
      psql -X -v ON_ERROR_STOP=1 -1 -f "$migration"
    done
    psql -X -v ON_ERROR_STOP=1 -f tests/db/sellers.sql
    node scripts/check-capacity.mjs
    ;;
  secrets-scan)
    gitleaks git --redact .
    ;;
  codeql)
    work=$(mktemp -d)
    codeql database create "$work/db" --language=javascript-typescript --source-root=.
    codeql database analyze "$work/db" javascript-security-and-quality.qls --format=sarif-latest --output="$work/report.sarif"
    node -e 'const r=JSON.parse(require("node:fs").readFileSync(process.argv[1])); if (!r.runs?.length || r.runs.some(run => !run.results || run.results.length)) process.exit(1)' "$work/report.sarif"
    ;;
  *) echo 'quality | dependency-audit | build | database | secrets-scan | codeql' >&2; exit 2 ;;
esac
