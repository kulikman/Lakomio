import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getServerEnv, getClientEnv, getRateLimitEnv } from "./env";
import { buildSecurityHeaders } from "./security-headers";
import { existsSync, readFileSync, readdirSync } from "node:fs";

afterEach(() => vi.unstubAllEnvs());
function configure(url: string) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "local-demo");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
  vi.stubEnv("LAKOMIO_RU_SUPABASE_ORIGIN", "https://api.example.ru");
}
describe("Размещение Lakomio", () => {
  it.each([
    "https://test.supabase.co",
    "https://other.ru",
    "https://api.example.ru:8443",
    "http://api.example.ru",
    "https://api.example.ru/q",
    "https://user@api.example.ru",
  ])("запрещает неподтверждённый адрес %s", (url) => {
    configure(url);
    expect(() => getClientEnv()).toThrow();
    expect(() => getServerEnv()).toThrow();
  });
  it.each(["https://api.example.ru", "http://127.0.0.1:54321"])(
    "принимает разрешённый адрес %s",
    (url) => {
      configure(url);
      expect(getServerEnv().NEXT_PUBLIC_SUPABASE_URL).toBe(url);
      expect(getClientEnv().NEXT_PUBLIC_SUPABASE_URL).toBe(url);
    }
  );
  it("отклоняет облачный адрес даже при ошибке в списке разрешений", () => {
    configure("https://test.supabase.co");
    vi.stubEnv("LAKOMIO_RU_SUPABASE_ORIGIN", "https://test.supabase.co");
    expect(() => getServerEnv()).toThrow();
  });
  it("не принимает облачный Redis вместо согласованного узла", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-only");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://cache.upstash.io");
    vi.stubEnv("LAKOMIO_RU_REDIS_ORIGIN", "https://cache.example.ru");
    expect(() => getRateLimitEnv()).toThrow();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://cache.example.ru");
    expect(getRateLimitEnv().UPSTASH_REDIS_REST_URL).toBe("https://cache.example.ru");
  });
  it("ограничивает клиентские подключения и загрузку медиа", () => {
    const csp = buildSecurityHeaders({ isDev: false })["Content-Security-Policy"];
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toMatch(/https:|wss:|unsafe-eval/);
  });
  it("не отправляет список пакетов в публичный реестр", () => {
    const script = JSON.parse(readFileSync("package.json", "utf8")).scripts["audit:prod"];
    expect(script).toBe("node scripts/audit-ru.mjs");
    for (const origin of ["", "https://registry.npmjs.org"]) {
      const result = spawnSync(process.execPath, ["scripts/audit-ru.mjs"], {
        env: { NODE_ENV: "test", PATH: "", LAKOMIO_RU_NPM_ORIGIN: origin },
        encoding: "utf8",
      });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain("LAKOMIO_RU_NPM_ORIGIN");
    }
  });
  it("не запускает сборки на GitHub и Vercel", () => {
    const dir = ".github/workflows";
    if (existsSync(dir))
      expect(readdirSync(dir).filter((name) => /\.ya?ml$/.test(name))).toEqual([]);
    expect(JSON.parse(readFileSync("vercel.json", "utf8")).git.deploymentEnabled).toBe(false);
  });
  it("не подключает внешние сборщики и Google Fonts", () => {
    const files = [
      "src/app/layout.tsx",
      "src/components/providers.tsx",
      "src/app/error.tsx",
      "src/instrumentation.ts",
    ];
    for (const path of files)
      expect(readFileSync(path, "utf8")).not.toMatch(
        /next\/font\/google|@vercel\/|@sentry\/|posthog/i
      );
  });
});
