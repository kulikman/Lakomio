import { describe, expect, it, vi } from "vitest";

import { buildSecurityHeaders } from "./security-headers";

describe("buildSecurityHeaders()", () => {
  it("keeps external analytics disabled even with legacy environment settings", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");

    const csp = buildSecurityHeaders({ isDev: false })["Content-Security-Policy"];

    expect(csp).not.toContain("posthog.com");
    expect(csp).not.toContain("supabase.co");
    vi.unstubAllEnvs();
    expect(csp).not.toContain("'unsafe-eval'");
  });
});
