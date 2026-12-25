import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-demo",
};
delete env.SUPABASE_SERVICE_ROLE_KEY;
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "34271"],
  { env, stdio: "inherit" }
);
try {
  const base = "http://127.0.0.1:34271";
  let health;
  for (let n = 0; n < 60 && child.exitCode === null; n++) {
    try {
      health = await fetch(base + "/api/health", { signal: AbortSignal.timeout(3000) });
      break;
    } catch {
      await delay(250);
    }
  }
  assert.equal(health?.status, 200, "liveness without an admin key");
  assert.equal((await health.json()).status, "ok");
  for (const path of ["/", "/login"]) {
    const res = await fetch(base + path, {
      signal: AbortSignal.timeout(10000),
      redirect: "manual",
    });
    assert.equal(res.status, 200, path);
    const html = await res.text();
    assert.match(html, /Lakomio/i);
    assert.doesNotMatch(
      html,
      /fonts\.googleapis|fonts\.gstatic|posthog\.com|sentry\.io|vercel-insights/i
    );
    assert.match(res.headers.get("content-security-policy") ?? "", /connect-src 'self';/);
  }
  const font = await fetch(base + "/fonts/manrope-cyrillic.woff2", { redirect: "error" });
  assert.equal(font.status, 200);
  assert.match(font.headers.get("content-type") ?? "", /font\/woff2/);
  assert.equal(Buffer.from(await font.arrayBuffer()).toString("ascii", 0, 4), "wOF2");
  console.log("Public routes, CSP and local font OK");
} finally {
  child.kill();
}
