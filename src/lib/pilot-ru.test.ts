import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function run(
  vars: Record<string, string | undefined>,
  localEnv = false,
  script = "scripts/pilot-ru.sh"
) {
  const cwd = mkdtempSync(join(tmpdir(), "lakomio-preflight-"));
  try {
    for (const dir of ["scripts", "supabase"]) mkdirSync(join(cwd, dir));
    for (const file of [script, "supabase/config.toml"]) copyFileSync(file, join(cwd, file));
    if (localEnv) writeFileSync(join(cwd, ".env.production"), "");
    return spawnSync("bash", [script, "--preflight"], {
      cwd,
      env: { NODE_ENV: "test", PATH: process.env.PATH, ...vars },
      encoding: "utf8",
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
const fixture = { LAKOMIO_CI_LOCATION: "beget-ru", LAKOMIO_TEST_ONLY: "1" };
describe("Изолированный пилот", () => {
  it.each([
    {},
    { ...fixture, LAKOMIO_CI_LOCATION: "other-ru" },
    { LAKOMIO_CI_LOCATION: "beget-ru" },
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

describe("Ограничение CI по месту запуска", () => {
  it.each(["other-ru", undefined])("отклоняет чужую или пустую метку %s", (location) => {
    const result = run({ LAKOMIO_CI_LOCATION: location }, false, "scripts/ci-ru.sh");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Beget");
  });
  it("допускает метку Beget до выбора задания без запуска сборки", () => {
    const result = run(fixture, false, "scripts/ci-ru.sh");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("quality | dependency-audit");
  });
});
