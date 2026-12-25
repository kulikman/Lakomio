import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function run(vars: Record<string, string | undefined>, localEnv = false) {
  const cwd = mkdtempSync(join(tmpdir(), "lakomio-preflight-"));
  try {
    for (const dir of ["scripts", "supabase"]) mkdirSync(join(cwd, dir));
    for (const file of ["scripts/pilot-ru.sh", "supabase/config.toml"])
      copyFileSync(file, join(cwd, file));
    if (localEnv) writeFileSync(join(cwd, ".env.production"), "");
    return spawnSync("bash", ["scripts/pilot-ru.sh", "--preflight"], {
      cwd,
      env: { NODE_ENV: "test", PATH: process.env.PATH, ...vars },
      encoding: "utf8",
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
const fixture = { LAKOMIO_CI_LOCATION: "timeweb-ru", LAKOMIO_TEST_ONLY: "1" };
describe("Изолированный пилот", () => {
  it.each([
    {},
    { LAKOMIO_CI_LOCATION: "timeweb-ru" },
    { ...fixture, GITHUB_ACTIONS: "true" },
    { ...fixture, VERCEL: "1" },
    { ...fixture, DATABASE_URL: "postgres://example.invalid" },
    { ...fixture, SUPABASE_SERVICE_ROLE_KEY: "external" },
    { ...fixture, NEXT_PUBLIC_SUPABASE_URL: "https://external.example.ru" },
    { ...fixture, UPSTASH_REDIS_REST_URL: "https://external.example.ru" },
    { ...fixture, DOCKER_HOST: "tcp://external.example.ru" },
  ])("отклоняет постороннее окружение %#", (env) => {
    const result = run(env);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Отказ");
  });
  it("отказывается использовать настройки рабочей среды", () => {
    expect(run(fixture, true).status).toBe(2);
  });
  it("проверяет конфигурацию без запуска сервисов", () => {
    const result = run(fixture);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("preflight only");
  });
});
