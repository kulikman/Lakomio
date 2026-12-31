import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import MaxSimulatorPage from "./page";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const query = { searchParams: Promise.resolve({}) };

afterEach(() => vi.unstubAllEnvs());

it("returns a missing page when simulation is disabled", async () => {
  vi.stubEnv("LAKOMIO_MAX_SIMULATION", "");
  await expect(async () => MaxSimulatorPage(query)).rejects.toMatchObject({
    digest: "NEXT_HTTP_ERROR_FALLBACK;404",
  });
});

it("opens an empty local dialogue without a seller session", async () => {
  vi.stubEnv("LAKOMIO_MAX_SIMULATION", "1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  const html = renderToStaticMarkup(await MaxSimulatorPage(query));
  expect(html).toContain("Имитация MAX");
  expect(html).toContain("Сообщений пока нет");
});
