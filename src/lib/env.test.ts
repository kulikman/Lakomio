import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { getServerEnv, getClientEnv, getPublicMetadataEnv, getEmailEnv } from "./env";

const VALID_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_APP_NAME: "Test App",
  NODE_ENV: "test" as const,
};

describe("getServerEnv()", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", VALID_ENV.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", VALID_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", VALID_ENV.SUPABASE_SERVICE_ROLE_KEY);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", VALID_ENV.NEXT_PUBLIC_APP_URL);
    vi.stubEnv("NEXT_PUBLIC_APP_NAME", VALID_ENV.NEXT_PUBLIC_APP_NAME);
    vi.stubEnv("NODE_ENV", VALID_ENV.NODE_ENV);
  });

  it("returns typed env when all required vars are present", () => {
    const env = getServerEnv();
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe(VALID_ENV.NEXT_PUBLIC_SUPABASE_URL);
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe(VALID_ENV.SUPABASE_SERVICE_ROLE_KEY);
  });

  it("throws when SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(() => getServerEnv()).toThrow("Invalid environment variables");
  });

  it("throws when SUPABASE_URL is not a valid URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not-a-url");
    expect(() => getServerEnv()).toThrow("Invalid environment variables");
  });
});

describe("getClientEnv()", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", VALID_ENV.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", VALID_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", VALID_ENV.NEXT_PUBLIC_APP_URL);
    vi.stubEnv("NEXT_PUBLIC_APP_NAME", VALID_ENV.NEXT_PUBLIC_APP_NAME);
  });

  it("returns only public env vars", () => {
    const env = getClientEnv();
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe(VALID_ENV.NEXT_PUBLIC_SUPABASE_URL);
    // Service role should not exist on client env type
    expect(env).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("does not export analytics settings or service origin approvals", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "unused");
    const env = getClientEnv();
    expect(env).not.toHaveProperty("NEXT_PUBLIC_POSTHOG_KEY");
    expect(env).not.toHaveProperty("LAKOMIO_RU_SUPABASE_ORIGIN");
  });
});

describe("getPublicMetadataEnv()", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns defaults when URL/name are unset (no Supabase vars required)", () => {
    const env = getPublicMetadataEnv();
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(env.NEXT_PUBLIC_APP_NAME).toBe("Lakomio");
  });

  it("reads overrides when set", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.com");
    vi.stubEnv("NEXT_PUBLIC_APP_NAME", "Example");
    const env = getPublicMetadataEnv();
    expect(env.NEXT_PUBLIC_APP_URL).toBe("https://example.com");
    expect(env.NEXT_PUBLIC_APP_NAME).toBe("Example");
  });

  it("throws when NEXT_PUBLIC_APP_URL is malformed", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "not-a-url");
    expect(() => getPublicMetadataEnv()).toThrow("Invalid public metadata environment");
  });
});

describe("getEmailEnv()", () => {
  const EMAIL_ENV = {
    LAKOMIO_EMAIL_ENABLED: "true",
    RUSENDER_API_URL: "https://api.rusender.ru/api/v1/public",
    LAKOMIO_RU_EMAIL_ORIGIN: "https://api.rusender.ru",
    RUSENDER_API_TOKEN: "rs_ck_v1_test",
    RUSENDER_FROM_EMAIL: "no-reply@lakomio.ru",
    RUSENDER_REPLY_TO_EMAIL: "support@lakomio.ru",
    RUSENDER_WEBHOOK_SECRET: "whsec_dGVzdC1zZWNyZXQ=",
  };

  beforeEach(() => {
    vi.unstubAllEnvs();
    for (const [key, value] of Object.entries(EMAIL_ENV)) vi.stubEnv(key, value);
    vi.stubEnv("RUSENDER_FROM_NAME", "Lakomio");
    vi.stubEnv("RUSENDER_REPLY_TO_NAME", "Поддержка Lakomio");
    vi.stubEnv("RUSENDER_TIMEOUT_MS", "10000");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("returns null when disabled or not configured", () => {
    vi.stubEnv("LAKOMIO_EMAIL_ENABLED", "false");
    expect(getEmailEnv()).toBeNull();
    vi.stubEnv("LAKOMIO_EMAIL_ENABLED", "");
    expect(getEmailEnv()).toBeNull();
  });

  it("returns typed email config when enabled", () => {
    expect(getEmailEnv()).toEqual({
      apiUrl: "https://api.rusender.ru/api/v1/public",
      apiToken: "rs_ck_v1_test",
      sendingKeyId: null,
      fromEmail: "no-reply@lakomio.ru",
      fromName: "Lakomio",
      replyToEmail: "support@lakomio.ru",
      replyToName: "Поддержка Lakomio",
      webhookSecret: "whsec_dGVzdC1zZWNyZXQ=",
      timeoutMs: 10000,
    });
  });

  it("parses optional sending key and default timeout", () => {
    vi.stubEnv("RUSENDER_SENDING_KEY_ID", "42");
    vi.stubEnv("RUSENDER_TIMEOUT_MS", undefined);
    const email = getEmailEnv();
    expect(email?.sendingKeyId).toBe(42);
    expect(email?.timeoutMs).toBe(10000);
  });

  it("requires secrets and sender when enabled", () => {
    for (const key of [
      "RUSENDER_API_TOKEN",
      "RUSENDER_FROM_EMAIL",
      "RUSENDER_REPLY_TO_EMAIL",
      "RUSENDER_WEBHOOK_SECRET",
    ]) {
      vi.stubEnv(key, "");
      expect(() => getEmailEnv()).toThrow("Invalid email environment variables");
      vi.stubEnv(key, EMAIL_ENV[key as keyof typeof EMAIL_ENV]);
    }
  });

  it("rejects unapproved or malformed api origins", () => {
    for (const value of [
      "https://api.example.ru/api/v1/public",
      "https://api.rusender.ru/api/v1/public/extra",
      "https://api.rusender.ru/api/v1/public?x=1",
      "http://api.rusender.ru/api/v1/public",
      "https://user@api.rusender.ru/api/v1/public",
    ]) {
      vi.stubEnv("RUSENDER_API_URL", value);
      expect(() => getEmailEnv()).toThrow();
    }
  });

  it("does not expose email secrets in client env", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    vi.stubEnv("NEXT_PUBLIC_APP_NAME", "Lakomio");
    const env = getClientEnv();
    expect(env).not.toHaveProperty("RUSENDER_API_TOKEN");
    expect(env).not.toHaveProperty("RUSENDER_WEBHOOK_SECRET");
    expect(env).not.toHaveProperty("RUSENDER_API_URL");
  });
});

describe("production limits", () => {
  it("does not allow local quotas for real SMS", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", undefined);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", undefined);
    try {
      const { getRateLimitEnv } = await import("./env");
      expect(() => getRateLimitEnv()).toThrow(/shared limiter/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
