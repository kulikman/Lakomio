import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
};
const shop = "00000000-0000-4000-8000-000000000002";
const item = "00000000-0000-4000-8000-000000000003";
const auth = {
  user,
  access_token: "test-only",
  refresh_token: "test-only",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
};
const cookie = "base64-" + Buffer.from(JSON.stringify(auth)).toString("base64url");
const key = "sb-127-auth-token";
const app = "http://127.0.0.1:34281";
const month = new Date().getUTCFullYear() + 1 + "-12";
const day = month + "-26";
const calendar = "calendar&month=" + month + "&day=" + day;
const data = {
  "/auth/v1/user": user,
  "/rest/v1/user_roles": [{ role: "seller" }],
  "/rest/v1/user_consents": ["terms", "personal_data"].map((consent_type) => ({
    consent_type,
    document_version: "2026-12-13",
  })),
  "/rest/v1/rpc/my_application": [
    { id: shop, display_name: "Пирожные Анны", city_id: "1", status: "verified", slug: "anna" },
  ],
  "/rest/v1/cities": [{ id: "1", name: "Волгоград", timezone: "Europe/Volgograd" }],
  "/rest/v1/rpc/my_items": [
    {
      id: item,
      title: "Вишнёвый торт",
      description: "С вишней, шоколадом и сливками",
      status: "draft",
      price_kopecks: 100050,
      lead_time_hours: 24,
    },
  ],
  "/rest/v1/rpc/my_photos": [],
  "/rest/v1/rpc/workshop_month": Array.from({ length: 31 }, (_, i) => ({
    day: month + "-" + String(i + 1).padStart(2, "0"),
    used: 0,
    slots: 2,
    requests: i === 25 ? 1 : 0,
  })),
  "/rest/v1/order_events": [],
  "/rest/v1/inquiries": [
    {
      id: item,
      brief: "Торт с вишней",
      phone: "+70000000000",
      portions: 8,
      event_date: day,
      stage: "request_submitted",
      created_at: day,
    },
  ],
};
// These responses are local fixtures, never connect this test to a real project.
assert.equal(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
  "http://127.0.0.1:54321"
);
const api = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  let body = "";
  for await (const chunk of req) body += chunk;
  res.setHeader("Content-Type", "application/json");
  if (path.endsWith("change_item")) {
    const { p_action, p_item } = JSON.parse(body);
    const target = data["/rest/v1/rpc/my_items"].find((row) => row.id === p_item);
    if (target && p_action === "archive") target.status = "archived";
    res.end(JSON.stringify(target ? "ok" : "missing"));
    return;
  }
  if (path.endsWith("save_item")) {
    const p = JSON.parse(body);
    assert.match(p.p_token, /^[0-9a-f-]{36}$/);
    data["/rest/v1/rpc/my_items"].unshift({
      id: shop,
      title: p.p_title,
      description: p.p_description,
      status: "draft",
      price_kopecks: p.p_price,
      lead_time_hours: p.p_hours,
    });
    res.end(JSON.stringify(shop));
    return;
  }
  if (path.endsWith("set_day_limit")) {
    const { p_slots } = JSON.parse(body);
    data["/rest/v1/rpc/workshop_month"][25].slots = p_slots;
    res.end(JSON.stringify("ok"));
    return;
  }
  if (path.endsWith("move_order")) {
    data["/rest/v1/inquiries"][0].stage = JSON.parse(body).p_to;
    res.end(JSON.stringify("ok"));
    return;
  }
  const row = data[path] ?? [];
  res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? row[0] : row));
});
await new Promise((r) => api.listen(54321, "127.0.0.1", r));
const env = {
  PATH: process.env.PATH,
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-demo",
};

const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "34281"],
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
  const route = app + "/seller/cabinet?tab=";
  for (const [tab, phrase] of [
    ["orders", "Торт с вишней"],
    ["items", "Вишнёвый торт"],
    [calendar, "Заказов в день"],
  ]) {
    const res = await fetch(route + tab, { headers: { cookie: key + "=" + cookie } });
    const body = await res.text();
    console.log(tab, res.status, body.includes(phrase));
    assert.ok(body.includes(phrase));
  }
  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: key, value: cookie, url: app }]);
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log(e.message.slice(0, 200)));
  page.setDefaultTimeout(15000);
  for (const tab of [calendar, "items", "orders"]) {
    await page.goto(route + tab, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log("mobile", tab, { overflow });
    assert.ok(!overflow);
    if (tab.startsWith("calendar")) {
      await page.getByLabel("Заказов в день").fill("3");
      await page.getByText("Сохранить лимит").click();
      await page.getByText("Сохранено", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/rpc/workshop_month"][25].slots, 3);
    }
    if (tab === "items") {
      await page.getByText("＋ Добавить изделие", { exact: true }).click();
      await page.getByLabel("Название", { exact: true }).first().fill("Торт Фисташка");
      await page.getByLabel("Описание", { exact: true }).first().fill("Торт с фисташковым кремом");
      await page.getByLabel("Цена, ₽", { exact: true }).first().fill("1700,50");
      await page.getByText("Создать черновик", { exact: true }).click();
      await page.getByRole("heading", { name: "Торт Фисташка" }).waitFor();
      assert.equal(data["/rest/v1/rpc/my_items"][0].price_kopecks, 170050);
      await page.getByRole("button", { name: "В архив", exact: true }).first().click();
      await page.getByText("В архиве", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/rpc/my_items"][0].status, "archived");
    }
    if (tab === "orders") {
      await page.getByText("Уточнить детали", { exact: true }).click();
      await page.getByText("Уточнение", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/inquiries"][0].stage, "clarification");
    }
  }
  console.log("browser passed");
} finally {
  await browser?.close();
  child.kill();
  api.close();
}
