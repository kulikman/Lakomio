import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

// Browser contract fixture only. Capacity/RLS/concurrency are checked separately in SQL.
assert.equal(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
  "http://127.0.0.1:54321"
);
const listener = createServer();
await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const app = `http://127.0.0.1:${port}`;
const owner = "00000000-0000-4000-8000-000000000001";
const buyer = "00000000-0000-4000-8000-000000000002";
const shop = "00000000-0000-4000-8000-000000000003";
const city = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Волгоград",
  timezone: "Europe/Volgograd",
  active: true,
};
const seller = {
  id: shop,
  profile_id: owner,
  city_id: city.id,
  slug: "anna",
  display_name: "Пирожные Анны",
  about: "Торты ручной работы",
  status: "verified",
  applied_at: "2026-12-20T08:00:00Z",
  verified_at: "2026-12-21T08:00:00Z",
};
const month = `${new Date().getUTCFullYear() + 1}-12`;
const day = month + "-26";
const reserved = new Set(["confirmed", "in_production", "ready", "completed"]);
let orders = [];
let events = [];
let slots = 1;
let transitionCalls = 0;
const used = () => orders.filter((row) => reserved.has(row.stage)).length;
const authUser = (id) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  phone: "+7999000000" + (id === owner ? "1" : "2"),
  phone_confirmed_at: "2026-12-20T08:00:00Z",
});
const rowsFor = (rows, search) =>
  rows.filter((row) =>
    [...search].every(([key, value]) => {
      if (value.startsWith("eq.")) return String(row[key]) === value.slice(3);
      if (value.startsWith("in.("))
        return value
          .slice(4, -1)
          .split(",")
          .map((item) => item.replaceAll('"', ""))
          .includes(String(row[key]));
      return true;
    })
  );
const api = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const p = raw ? JSON.parse(raw) : {};
  const actor = req.headers.authorization === "Bearer owner-test" ? owner : buyer;
  const send = (value, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  };
  const rows = (value) => {
    const filtered = rowsFor(value, url.searchParams);
    if (req.method === "HEAD") {
      res.setHeader("Content-Range", "0-0/" + filtered.length);
      return send(null);
    }
    return send(
      req.headers.accept?.includes("vnd.pgrst.object") ? (filtered[0] ?? null) : filtered
    );
  };
  if (path.endsWith("/booking_day")) return send("open");
  if (path.endsWith("/workshop_calendar") || path.endsWith("/workshop_vacations")) return send([]);
  if (path === "/auth/v1/user") return send(authUser(actor));
  if (path === "/rest/v1/user_roles") return send([{ role: actor === owner ? "seller" : "buyer" }]);
  if (path === "/rest/v1/user_consents")
    return send(
      ["terms", "personal_data"].map((consent_type) => ({
        consent_type,
        document_version: "2026-12-13",
      }))
    );
  if (path === "/rest/v1/cities") return rows([city]);
  if (path === "/rest/v1/sellers") return rows([seller]);
  if (path === "/rest/v1/profiles") return rows([{ id: buyer, display_name: "Алёна" }]);
  if (
    ["products", "product_labels", "seller_tax_guides", "notifications", "shop_fulfillment", "storefront_orders"].some(
      (name) => path === "/rest/v1/" + name
    )
  )
    return rows([]);
  if (path.endsWith("/public_shop_reviews")) return send({ count:0,rating:null,photoCount:0,videoCount:0,products:[],rows:[] });
  if (path.endsWith("/my_application")) return rows(actor === owner ? [seller] : []);
  if (path.endsWith("/submit_inquiry")) {
    assert.equal(req.headers.authorization, "Bearer test-only");
    const duplicate = orders.find((row) => row.submission_id === p.p_token);
    if (duplicate) return send(true);
    if (slots !== null && used() >= slots) return send({ message: "day_full", code: "P0001" }, 400);
    orders.push({
      id: `11111111-1111-4111-8111-${String(orders.length + 1).padStart(12, "0")}`,
      seller_id: shop,
      customer_id: buyer,
      submission_id: p.p_token,
      brief: p.p_brief,
      phone: p.p_phone,
      portions: p.p_portions,
      event_date: p.p_date,
      budget_rub: p.p_budget,
      stage: "request_submitted",
      price_kopecks: null,
      terms: null,
      created_at: new Date().toISOString(),
    });
    return send(true);
  }
  if (path === "/rest/v1/inquiries") return rows(orders);
  if (path.endsWith("/my_inquiries"))
    return rows(
      orders.map((row) => ({
        ...row,
        seller_slug: seller.slug,
        seller_display_name: seller.display_name,
      }))
    );
  if (path.endsWith("/my_inquiry_events"))
    return send(events.filter((row) => row.inquiry_id === p.p_id));
  if (path === "/rest/v1/order_events") return rows(events.toReversed());
  if (path.endsWith("/workshop_month"))
    return send(
      Array.from({ length: 31 }, (_, i) => ({
        day: month + "-" + String(i + 1).padStart(2, "0"),
        slots: i === 25 ? slots : null,
        used: i === 25 ? used() : 0,
        requests:
          i === 25
            ? orders.filter(
                (row) => !reserved.has(row.stage) && !["cancelled", "declined"].includes(row.stage)
              ).length
            : 0,
      }))
    );
  if ((path.endsWith("/set_day_limit") || path.endsWith("/set_day_override"))) {
    if (p.p_slots !== null && p.p_slots < used()) return send("busy");
    slots = p.p_slots;
    return send("ok");
  }
  if (path.endsWith("/move_order")) {
    transitionCalls++;
    const order = orders.find((row) => row.id === p.p_id);
    if (!order) return send("missing");
    if (order.stage !== p.p_from) return send("stale");
    if (["quoted", "cancelled", "declined"].includes(p.p_to) && !p.p_note?.trim())
      return send("note");
    if (p.p_to === "confirmed" && slots !== null && used() >= slots) return send("full");
    if (p.p_to === "quoted") {
      order.price_kopecks = p.p_price;
      order.terms = p.p_note;
    }
    events.push({
      id: events.length + 1,
      inquiry_id: order.id,
      before_stage: order.stage,
      stage: p.p_to,
      price_kopecks: order.price_kopecks,
      note: p.p_note,
      created_at: new Date().toISOString(),
    });
    order.stage = p.p_to;
    return send("ok");
  }
  return send({ message: "unexpected " + path }, 404);
});
await new Promise((resolve) => api.listen(54321, "127.0.0.1", resolve));
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
  {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "test",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-demo",
      SUPABASE_SERVICE_ROLE_KEY: "test-only",
    },
    stdio: "inherit",
  }
);
let browser;
try {
  for (let n = 0; n < 80; n++) {
    assert.equal(child.exitCode, null, "app exited before becoming ready");
    try {
      await fetch(app + "/api/health");
      break;
    } catch {
      await delay(200);
    }
  }
  browser = await chromium.launch({ channel: "chrome" });
  for (const width of [375, 320]) {
    orders = [];
    events = [];
    slots = 1;
    seller.display_name = "Пирожные Анны";
    const contexts = await Promise.all(
      [buyer, owner].map(async (id) => {
        const context = await browser.newContext({
          viewport: { width, height: 812 },
          isMobile: true,
          hasTouch: true,
        });
        const auth = {
          user: authUser(id),
          access_token: id === owner ? "owner-test" : "buyer-test",
          refresh_token: "test-only",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: "bearer",
        };
        await context.addCookies([
          {
            name: "sb-127-auth-token",
            value: "base64-" + Buffer.from(JSON.stringify(auth)).toString("base64url"),
            url: app,
          },
        ]);
        return context;
      })
    );
    const [customer, baker] = await Promise.all(contexts.map((context) => context.newPage()));
    const errors = [];
    for (const page of [customer, baker]) {
      page.setDefaultTimeout(10000);
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
    }
    const checkWidth = async (page) =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        "horizontal overflow: " + page.url()
      );
    const shot = async (page, name) => {
      await checkWidth(page);
      if (process.env.LAKOMIO_QA_OUTPUT) {
        await mkdir(process.env.LAKOMIO_QA_OUTPUT, { recursive: true });
        await page.screenshot({
          path: `${process.env.LAKOMIO_QA_OUTPUT}/${width}-${name}.png`,
          fullPage: true,
        });
      }
    };
    const request = async (brief) => {
      await customer.goto(app + "/catalog/anna");
      await customer.getByLabel("Какой десерт вы хотите?").fill(brief);
      await customer.getByLabel("К какой дате").fill(day);
      await customer.getByLabel("Сколько порций").fill("8");
      await customer.getByRole("checkbox").check();
      await customer.getByRole("button", { name: "Отправить запрос", exact: true }).click();
      await expect(
        customer
          .getByRole("status")
          .or(customer.getByRole("alert"))
          .filter({ hasText: /Запрос отправлен|На эту дату нет мест/ })
      ).toBeVisible();
    };
    await request("Вишнёвый торт");
    await expect(customer.getByRole("status")).toContainText("Дата пока не забронирована");
    await expect(customer.getByRole("link", { name: "Открыть мои запросы" })).toBeVisible();
    await shot(customer, "request-sent");
    await customer.getByRole("link", { name: "Открыть мои запросы" }).click();
    await customer.getByRole("link", { name: "Открыть", exact: true }).click();
    await expect(customer.getByRole("heading", { name: "Текущий шаг" })).toBeVisible();
    await expect(customer.getByText(/Дата пока не забронирована/)).toBeVisible();
    await request("Медовик");
    await request("Капкейки");
    assert.equal(orders.length, 3);
    assert.equal(used(), 0);
    await baker.goto(app + "/seller/cabinet?tab=orders");
    const card = (brief) =>
      baker.getByRole("article").filter({ has: baker.getByText(brief, { exact: true }) });
    const move = async (brief, title, fill) => {
      await card(brief).getByRole("button", { name: title, exact: true }).click();
      const dialog = baker.getByRole("dialog", { name: title });
      await expect(dialog).toBeVisible();
      if (title === "Подтвердить заказ")
        await expect(
          dialog.getByText("Заказ займёт одно место в календаре на дату выдачи.")
        ).toBeVisible();
      if (fill) await fill(dialog);
      await dialog.getByRole("button", { name: title, exact: true }).click();
      return dialog;
    };
    const declined = await move("Капкейки", "Отклонить запрос", async (dialog) => {
      await dialog.getByLabel("Причина").fill("Не готовлю капкейки");
    });
    await expect(declined).toBeHidden();
    await customer.goto(app + "/account/requests/" + orders[2].id);
    await expect(customer.getByText("Причина: Не готовлю капкейки")).toBeVisible();
    await shot(customer, "declined");
    for (const brief of ["Вишнёвый торт", "Медовик"]) {
      const dialog = await move(brief, "Записать предложение", async (dialog) => {
        await dialog.getByLabel("Цена, ₽").fill("4800,50");
        await dialog.getByLabel("Условия предложения").fill("Самовывоз в 15:00, без орехов.");
      });
      await expect(dialog).toBeHidden();
    }
    await customer.goto(app + "/account/requests/" + orders[0].id);
    await expect(customer.getByRole("heading", { name: "Предложение кондитера" })).toBeVisible();
    await expect(customer.getByText(/До подтверждения дата не забронирована/)).toBeVisible();
    await expect(customer.getByText("4 800,50 ₽", { exact: true }).first()).toBeVisible();
    await shot(customer, "quote");
    await move("Вишнёвый торт", "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(
      card("Вишнёвый торт").getByRole("button", { name: "Начать работу" })
    ).toBeVisible();
    assert.equal(used(), 1);
    await customer.reload();
    await expect(customer.getByText("Заказ подтверждён.", { exact: true })).toBeVisible();
    await expect(customer.getByText(/Изменение и отмену оформляет кондитер/)).toBeVisible();
    const full = await move("Медовик", "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(full.getByRole("alert")).toContainText("Все места заняты");
    assert.equal(orders[1].stage, "quoted");
    await shot(baker, "full-day");
    await full.getByRole("button", { name: "Закрыть", exact: true }).click();
    await baker.goto(app + `/seller/cabinet?tab=calendar&month=${month}&day=${day}`);
    await expect(baker.getByRole("heading", { name: /занято 1 · запросов 1/ })).toBeVisible();
    await baker.getByLabel("Заказов в день", { exact: true }).fill("0");
    assert.equal(
      await baker.getByLabel("Заказов в день", { exact: true }).evaluate((input) => input.validity.rangeUnderflow),
      true
    );
    await baker.getByLabel("Заказов в день", { exact: true }).fill("1");
    const before = transitionCalls;
    await card("Вишнёвый торт")
      .getByRole("button", { name: "Отменить заказ", exact: true })
      .click();
    const cancel = baker.getByRole("dialog", { name: "Отменить заказ" });
    await expect(
      cancel.getByText("Место в календаре освободится. Покупатель увидит причину отмены.")
    ).toBeVisible();
    await cancel.getByRole("button", { name: "Отменить заказ", exact: true }).click();
    assert.equal(transitionCalls, before, "empty reason submitted");
    await cancel.getByLabel("Причина").fill("Покупатель попросил отменить");
    await cancel.getByRole("button", { name: "Отменить заказ", exact: true }).click();
    await expect(cancel).toBeHidden();
    await expect(baker.getByRole("heading", { name: /занято 0 · запросов 1/ })).toBeVisible();
    assert.equal(used(), 0);
    await baker.getByLabel("Заказов в день", { exact: true }).fill("0");
    await baker.getByRole("button", { name: "Сохранить лимит" }).click();
    await expect.poll(() => slots).toBe(0);
    const closed = await move("Медовик", "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(closed.getByRole("alert")).toContainText("Все места заняты");
    await closed.getByRole("button", { name: "Закрыть", exact: true }).click();
    await baker.getByLabel("Заказов в день", { exact: true }).fill("1");
    await baker.getByRole("button", { name: "Сохранить лимит" }).click();
    await expect.poll(() => slots).toBe(1);
    await customer.goto(app + "/account/requests/" + orders[0].id);
    await expect(customer.getByText("Причина: Покупатель попросил отменить")).toBeVisible();
    await expect(customer.getByRole("link", { name: "Оставить новый запрос" })).toBeVisible();
    await shot(customer, "cancelled");
    await move("Медовик", "Подтвердить заказ", (dialog) => dialog.getByRole("checkbox").check());
    for (const [action, stage, text] of [
      ["Начать работу", "in_production", "Кондитер готовит заказ."],
      ["Готов к выдаче", "ready", "Заказ готов к выдаче."],
      ["Отметить выдачу", "completed", "Заказ выдан."],
    ]) {
      await card("Медовик").getByRole("button", { name: action, exact: true }).click();
      await expect.poll(() => orders[1].stage).toBe(stage);
      await customer.goto(app + "/account/requests/" + orders[1].id);
      await expect(customer.getByText(text, { exact: stage !== "ready" })).toBeVisible();
      await shot(customer, stage);
    }
    await expect(customer.getByText("Заказ выдан.", { exact: true })).toBeVisible();
    await expect(baker.getByRole("heading", { name: /занято 1 · запросов 0/ })).toBeVisible();
    assert.equal(used(), 1, "completed work must remain counted");
    await shot(baker, "completed-calendar");
    await request("Ещё один торт");
    await expect(
      customer.getByRole("alert").filter({ hasText: "На эту дату нет мест" })
    ).toBeVisible();
    assert.equal(orders.length, 3);
    seller.display_name = "Я".repeat(80);
    orders[1].brief = "Я".repeat(1000);
    orders[1].terms = "Я".repeat(500);
    await customer.goto(app + "/account/requests/" + orders[1].id);
    await shot(customer, "long-text-detail");
    await customer.goto(app + "/account/requests?status=all");
    await shot(customer, "long-text-list");
    assert.deepEqual(errors, []);
    await Promise.all(contexts.map((context) => context.close()));
    console.log(
      `Order request, quote, full date, cancellation, production and handover passed at ${width}px`
    );
  }
} finally {
  await browser?.close();
  child.kill("SIGTERM");
  api.closeAllConnections();
  await new Promise((resolve) => api.close(resolve));
}
