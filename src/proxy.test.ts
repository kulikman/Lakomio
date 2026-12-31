import { describe, expect, it } from "vitest";

import { isSessionFreePath } from "./lib/session-free-paths";

describe("isSessionFreePath()", () => {
  it("passes health and rusender webhook without session", () => {
    expect(isSessionFreePath("/api/health")).toBe(true);
    expect(isSessionFreePath("/api/webhooks/rusender")).toBe(true);
  });

  it("requires session for account, admin and other api paths", () => {
    expect(isSessionFreePath("/account")).toBe(false);
    expect(isSessionFreePath("/admin")).toBe(false);
    expect(isSessionFreePath("/api/photos/1")).toBe(false);
    expect(isSessionFreePath("/api/webhooks/rusender/extra")).toBe(false);
  });
});
