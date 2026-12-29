import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const userId = "00000000-0000-4000-8000-000000000001";
const activeId = "11111111-1111-4111-8111-111111111111";
const completedId = "22222222-2222-4222-8222-222222222222";
const notificationId = "33333333-3333-4333-8333-333333333333";
const user = { id: userId, aud: "authenticated", role: "authenticated", phone: "+79991234567" };
const auth = {
  user,
  access_token: "test-only",
  refresh_token: "test-only",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
};
const cookie = "base64-" + Buffer.from(JSON.stringify(auth)).toString("base64url");
const key = "sb-127-auth-token";
const app = "http://127.0.0.1:34291";

const cityId = "44444444-4444-4444-8444-444444444444";
let profile = { id: userId, display_name: "Алёна", avatar_url: null, city_id: cityId };
let profilePatched = false;
let notificationPatched = false;
const inquiries = [
  {
    id: activeId,
    seller_slug: "anna",
    seller_display_name: "Пирожные Анны",
    event_date: "2027-01-15",
    portions: 8,
    budget_rub: 5000,
    brief: "Торт с вишней и шоколадом",
    stage: "quoted",
    price_kopecks: 250000,
    terms: "Доставка 15 января после 12:00",
    created_at: "2026-12-20T10:00:00Z",
  },
  {
    id: completedId,
    seller_slug: "anna",
    seller_display_name: "Пирожные Анны",
    event_date: "2026-12-30",
    portions: 6,
    budget_rub: 3000,
    brief: "Медовик",
    stage: "completed",
    price_kopecks: 180000,
    terms: "Самовывоз",
    created_at: "2026-12-10T10:00:00Z",
  },
];
const events = [
  {
    id: 1,
    stage: "quoted",
    price_kopecks: 250000,
    note: "Торт с вишней и шоколадом",
    created_at: "2026-12-20T11:00:00Z",
  },
  {
    id: 2,
    stage: "clarification",
    price_kopecks: null,
    note: null,
    created_at: "2026-12-20T10:30:00Z",
  },
];
const notifications = [
  {
    id: notificationId,
    user_id: userId,
    title: "Кондитер предложил цену",
    body: null,
    href: `/account/requests/${activeId}`,
    read: false,
    kind: "info",
    created_at: "2026-12-20T11:00:00Z",
  },
];
const consents = ["terms", "personal_data"].map((consent_type) => ({
  consent_type,
  document_version: "2026-12-13",
  accepted_at: "2026-12-01T10:00:00Z",
}));

assert.equal(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
  "http://127.0.0.1:54321"
);

const api = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  const search = url.searchParams;
  let body = "";
  for await (const chunk of req) body += chunk;
  res.setHeader("Content-Type", "application/json");

  if (path === "/auth/v1/user") {
    if (req.headers.authorization !== "Bearer test-only") {
      res.statusCode = 401;
      return res.end(JSON.stringify({ message: "no session" }));
    }
    return res.end(JSON.stringify(user));
  }
  if (path === "/rest/v1/storefront_orders") return res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? null : []));
  if (path === "/rest/v1/user_roles") return res.end(JSON.stringify([{ role: "buyer" }]));
  if (path === "/rest/v1/user_consents") return res.end(JSON.stringify(consents));
  if (path === "/rest/v1/cities") {
    const all = [
      { id: cityId, name: "Волгоград" },
      { id: "55555555-5555-4555-8555-555555555555", name: "Волжский" },
    ];
    const idFilter = search.get("id");
    const rows = idFilter?.startsWith("eq.")
      ? all.filter((city) => "eq." + city.id === idFilter)
      : all;
    return res.end(JSON.stringify(rows));
  }
  if (path === "/rest/v1/profiles") {
    if (req.method === "PATCH") {
      const patch = JSON.parse(body || "{}");
      profile = { ...profile, ...patch };
      profilePatched = true;
      res.statusCode = 204;
      return res.end();
    }
    return res.end(
      JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object+json") ? profile : [profile])
    );
  }
  if (path === "/rest/v1/notifications") {
    if (req.method === "PATCH") {
      const patch = JSON.parse(body || "{}");
      if (search.get("id")?.startsWith("eq.")) {
        for (const item of notifications)
          if ("eq." + item.id === search.get("id")) Object.assign(item, patch);
        notificationPatched = true;
      }
      res.statusCode = 204;
      return res.end();
    }
    if (req.method === "HEAD" || search.get("select") === "id") {
      const unread = notifications.filter((item) => !item.read).length;
      res.setHeader("Content-Range", "0-0/" + unread);
      return res.end();
    }
    return res.end(JSON.stringify(notifications));
  }
  if (path === "/rest/v1/rpc/my_inquiries") {
    let rows = [...inquiries];
    if (search.get("id")?.startsWith("eq.")) {
      rows = rows.filter((row) => "eq." + row.id === search.get("id"));
      if (req.headers.accept?.includes("vnd.pgrst.object+json"))
        return res.end(JSON.stringify(rows[0] ?? null));
    }
    const stages = search.get("stage");
    if (stages?.startsWith("in.(")) {
      const allowed = stages
        .slice(4, -1)
        .split(",")
        .map((item) => item.replace(/^"|"$/g, ""));
      rows = rows.filter((row) => allowed.includes(row.stage));
    }
    return res.end(JSON.stringify(rows));
  }
  if (path === "/rest/v1/rpc/my_inquiry_events") {
    const { p_id } = JSON.parse(body || "{}");
    return res.end(JSON.stringify(p_id === activeId ? events : []));
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ message: "unexpected " + req.method + " " + url.pathname }));
});

await new Promise((resolve) => api.listen(54321, "127.0.0.1", resolve));
const env = {
  PATH: process.env.PATH,
  SUPABASE_SERVICE_ROLE_KEY: "test-only",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-demo",
};
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "34291"],
  { env, stdio: "inherit" }
);

let browser;
try {
  for (let n = 0; n < 80; n++) {
    try {
      await fetch(app + "/api/health");
      break;
    } catch {
      await delay(200);
    }
  }
  const guest = await fetch(app + "/account", { redirect: "manual" });
  const guestBody = await guest.text();
  assert.ok(guest.status === 307 || guest.status === 200);
  assert.ok(
    guest.headers.get("location") === "/login?to=%2Faccount" ||
      guestBody.includes("/login?to=%2Faccount")
  );

  const headers = { cookie: key + "=" + cookie };
  for (const [path, phrase] of [
    ["/account", "Здравствуйте, Алёна"],
    ["/account/requests", "Пирожные Анны"],
    ["/account/requests/" + activeId, "Предложение кондитера"],
    ["/account/notifications", "Кондитер предложил цену"],
    ["/account/settings", "Личные данные"],
    ["/account/consents", "Пользовательское соглашение"],
    ["/legal/terms", "Пользовательское соглашение"],
    ["/legal/personal-data", "Согласие на обработку персональных данных"],
  ]) {
    const res = await fetch(app + path, { headers });
    const text = await res.text();
    console.log(path, res.status, text.includes(phrase));
    assert.equal(res.status, 200, path);
    assert.ok(text.includes(phrase), path + " missing: " + phrase);
  }
  const activeOnly = await fetch(app + "/account/requests?status=active", { headers });
  const activeHtml = await activeOnly.text();
  assert.ok(activeHtml.includes("Пирожные Анны"));
  assert.ok(!activeHtml.includes("Медовик"));

  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: key, value: cookie, url: app }]);
  const page = await context.newPage();
  const browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push("pageerror: " + error.message));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push("console: " + message.text());
  });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "failed";
    if (reason === "net::ERR_ABORTED") return;
    browserErrors.push("requestfailed: " + request.method() + " " + new URL(request.url()).pathname + " (" + reason + ")");
  });
  page.on("response", (response) => {
    if (response.status() >= 500) {
      browserErrors.push("http " + response.status() + ": " + new URL(response.url()).pathname);
    }
  });
  page.setDefaultTimeout(15000);

  for (const path of [
    "/account",
    "/account/requests",
    "/account/requests/" + activeId,
    "/account/notifications",
    "/account/settings",
    "/account/consents",
  ]) {
    await page.goto(app + path, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log("mobile", path, { overflow });
    assert.ok(!overflow, path + " horizontal overflow");
    assert.equal(await page.getByRole("link", { name: "Кабинет" }).count(), 1);
  }

  const sellerTerms = page.getByRole("link", { name: "Условия для кондитера" });
  await expect(sellerTerms).toHaveCount(0);
  consents.push({
    consent_type: "seller_terms",
    document_version: "2026-12-13",
    accepted_at: "2026-12-20T21:30:00Z",
  });
  await page.reload({ waitUntil: "networkidle" });
  await expect(sellerTerms).toHaveAttribute("href", "/legal/terms/2026-12-13#seller-terms");
  await expect(page.getByRole("listitem").filter({ has: sellerTerms })).toContainText(
    /версия 2026-12-13 · 21\.12\.2026,? 00:30/
  );
  console.log("account history shows the accepted seller edition and Moscow timestamp");

  await page.goto(app + "/account/settings", { waitUntil: "networkidle" });
  await page.goto(app + "/account/settings", { waitUntil: "networkidle" });
  await page.getByLabel("Имя").fill("Алёна Новая");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Сохранено", { exact: true }).waitFor();
  assert.ok(profilePatched);
  assert.equal(profile.display_name, "Алёна Новая");

  await page.goto(app + "/account/notifications", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Отметить прочитанным" }).click();
  await delay(500);
  assert.ok(notificationPatched);
  assert.deepEqual(browserErrors, [], "browser errors: " + browserErrors.join("; "));
  console.log("buyer browser passed");
} finally {
  await browser?.close();
  child.kill();
  api.close();
}
