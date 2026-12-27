#!/usr/bin/env bash
# Only on an isolated, disposable Linux VM. Require provider network isolation before starting.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
deny() { echo "Отказ. $1" >&2; exit 2; }
[[ ${LAKOMIO_CI_LOCATION:-} == beget-ru && ${LAKOMIO_TEST_ONLY:-} == 1 ]] || deny 'Требуется тестовый узел Beget в РФ'
for key in GITHUB_ACTIONS VERCEL DATABASE_URL SUPABASE_SERVICE_ROLE_KEY NEXT_PUBLIC_SUPABASE_URL \
  NEXT_PUBLIC_SUPABASE_ANON_KEY NEXT_PUBLIC_APP_URL SUPABASE_URL SUPABASE_ACCESS_TOKEN \
  UPSTASH_REDIS_REST_TOKEN UPSTASH_REDIS_REST_URL DOCKER_CONTEXT DOCKER_HOST; do
  [[ -z ${!key:-} ]] || deny "Посторонняя переменная $key"
done
for file in .env .env.*; do
  [[ ! -e "$file" || "$file" == .env.example ]] || deny 'Локальные настройки не допускаются'
done
grep -Fxq 'auth_token = "local-test-placeholder"' supabase/config.toml || deny 'Ожидается заглушка SMS'
grep -Fxq '79999999999 = "123456"' supabase/config.toml || deny 'Отсутствует тестовый код'
if [[ ${1:-} == --preflight ]]; then
  echo 'preflight only: сервисы не запускались'
  exit 0
fi
[[ ${1:-} == --run && $# == 1 ]] || deny 'Нужен явный параметр --run'
[[ $(uname -s) == Linux && $(id -u) != 0 ]] || deny 'Нужен отдельный пользователь Linux'
[[ $(node -p 'process.versions.node.split(".")[0]') == 24 ]] || deny 'Нужен Node 24'
[[ $(git rev-parse HEAD) == "${LAKOMIO_TEST_SHA:-}" && -z $(git status --porcelain) ]] || deny 'Проверьте SHA и чистоту рабочей копии'
[[ $(docker context inspect --format '{{.Endpoints.docker.Host}}') == unix://* ]] || deny 'Только локальный Docker'
[[ -z $(docker ps -aq) ]] || deny 'Нужен чистый тестовый Docker'
[[ $(supabase --version) == 2.90.0 ]] || deny 'Нужен Supabase CLI 2.90.0'
for image in redis:7-alpine hiett/serverless-redis-http:latest; do
  docker image inspect "$image" >/dev/null || deny 'Подготовьте проверенные образы в РФ'
done
export NEXT_TELEMETRY_DISABLED=1 HUSKY=0 CI=true
export NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export UPSTASH_REDIS_REST_URL=http://127.0.0.1:8079
UPSTASH_REDIS_REST_TOKEN=$(node -p 'crypto.randomUUID()')
export UPSTASH_REDIS_REST_TOKEN
# Supabase binds several ports, so require a machine isolated at the provider level.
[[ ${LAKOMIO_NETWORK_ISOLATED:-} == 1 ]] || deny 'Изоляция сети не подтверждена'
pnpm install --frozen-lockfile --offline
work=$(mktemp -d)
tag="lakomio-pilot-$(node -p 'crypto.randomUUID()')"
cleanup() {
  set +e
  for pid in ${primary:-} ${secondary:-}; do kill "$pid" 2>/dev/null; done
  if [[ -n ${started:-} ]]; then (cd "$work" && supabase stop --no-backup >/dev/null); fi
  if [[ -n ${rest:-} ]]; then docker rm -f "$rest" >/dev/null; fi
  if [[ -n ${cache:-} ]]; then docker rm -fv "$cache" >/dev/null; fi
  if [[ -n ${network:-} ]]; then docker network rm "$network" >/dev/null; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
mkdir "$work/supabase"
cp -R supabase/migrations "$work/supabase/"
sed -e "s/^project_id = .*/project_id = \"$tag\"/" \
  -e '/^\[auth.sms.test_otp\]/a 79999999998 = "123456"\n79999999997 = "123456"\n79999999996 = "123456"' \
  supabase/config.toml > "$work/supabase/config.toml"
started=1
(cd "$work" && supabase start -x studio,postgres-meta,edge-runtime,logflare,vector,supavisor,mailpit,realtime,imgproxy >/dev/null && supabase status -o json > status.json)
read_field() { node -e 'const value = require(process.argv[1])[process.argv[2]]; if (!value) process.exit(1); process.stdout.write(value)' "$work/status.json" "$1"; }
[[ $(read_field API_URL) == "$NEXT_PUBLIC_SUPABASE_URL" ]] || deny 'Проверка локального API не прошла'
NEXT_PUBLIC_SUPABASE_ANON_KEY=$(read_field ANON_KEY)
export NEXT_PUBLIC_SUPABASE_ANON_KEY
network=$(docker network create "$tag")
cache=$(docker run --pull=never -d --name "$tag-redis" --network "$tag" redis:7-alpine)
rest=$(docker run --pull=never -d --network "$tag" -p 127.0.0.1:8079:80 -e SRH_MODE=env \
  -e "SRH_TOKEN=$UPSTASH_REDIS_REST_TOKEN" -e "SRH_CONNECTION_STRING=redis://$tag-redis:6379" hiett/serverless-redis-http:latest)
pnpm build
SUPABASE_SERVICE_ROLE_KEY=$(read_field SERVICE_ROLE_KEY)
export SUPABASE_SERVICE_ROLE_KEY
for port in 3000 3001; do
  node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$port" &
  if [[ $port == 3000 ]]; then primary=$!; else secondary=$!; fi
  curl --noproxy '*' --retry 15 --retry-connrefused --retry-delay 1 -fsS "http://127.0.0.1:$port/api/health"
  kill -0 "$!"
done
node scripts/isolated-pilot.mjs
