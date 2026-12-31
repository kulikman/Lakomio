import { beforeEach, expect, it, vi } from "vitest";
import { uploadReviewMedia } from "./review-media";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  upload: vi.fn(),
  attach: vi.fn(),
  normalize: vi.fn(),
}));
vi.mock("@/lib/env", () => ({
  getPublicMetadataEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://lakomio.example" }),
}));
vi.mock("@/lib/rate-limit", () => ({ limit: async () => ({ success: true }) }));
vi.mock("./lib/photo", () => ({ normalizePhoto: mocks.normalize }));
vi.mock("./lib/review-video", () => ({ normalizeReviewVideo: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.user },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { id: "38000000-0000-4000-8000-000000000001", status: "draft" },
            error: null,
          }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: { from: () => ({ upload: mocks.upload, remove: async () => ({ error: null }) }) },
    rpc: mocks.attach,
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ data: { user: { id: "38000000-0000-4000-8000-000000000002" } } });
  mocks.normalize.mockResolvedValue(Buffer.from("webp"));
  mocks.upload.mockResolvedValue({ error: null });
  mocks.attach.mockResolvedValue({ data: "ok", error: null });
});
function request(origin: string, host = "127.0.0.1:34338") {
  const form = new FormData();
  form.set("review", "38000000-0000-4000-8000-000000000001");
  form.set("file", new File(["fixture"], "photo.png", { type: "image/png" }));
  // Next's internal URL can differ from the actual Host behind its server/proxy.
  return new Request("http://localhost:34338/api/review-media", {
    method: "POST",
    headers: { origin, host },
    body: form,
  });
}
it("accepts the real same-origin Host when Next uses an internal hostname", async () => {
  const result = await uploadReviewMedia(request("http://127.0.0.1:34338"));
  expect(result.status).toBe(200);
  expect(mocks.attach).toHaveBeenCalledOnce();
});
it("rejects a foreign origin before reading a session or processing a file", async () => {
  const result = await uploadReviewMedia(request("https://foreign.example"));
  expect(result.status).toBe(403);
  expect(mocks.user).not.toHaveBeenCalled();
});
it("rejects an oversized declared body without processing media", async () => {
  const req = request("http://127.0.0.1:34338");
  req.headers.set("content-length", String(27 * 1024 * 1024));
  expect((await uploadReviewMedia(req)).status).toBe(413);
  expect(mocks.normalize).not.toHaveBeenCalled();
});
