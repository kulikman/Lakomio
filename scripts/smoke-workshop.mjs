import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";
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
let saved = null;
let audit = "";
let applicationSubmissions = 0;
const data = {
  "/rest/v1/rpc/my_shop_options": [],
  "/rest/v1/shop_fulfillment": [],
  "/rest/v1/storefront_orders": [],
  "/rest/v1/workshop_calendar": [],
  "/rest/v1/workshop_vacations": [],
  "/rest/v1/rpc/my_customers": [
    {
      customer_id: user.id,
      customer_kind: "account",
      contact: null,
      name: "Алёна",
      preferences: "",
      phone: "+70000000000",
      requests: 1,
      completed: 0,
      last_seen: day,
    },
  ],
  "/auth/v1/user": user,
  "/rest/v1/user_roles": [{ role: "seller" }],
  "/rest/v1/user_consents": ["terms", "personal_data"].map((consent_type) => ({
    consent_type,
    document_version: "2026-12-13",
  })),
  "/rest/v1/rpc/my_application": [
    {
      id: shop,
      display_name: "Пирожные Анны",
      city_id: "44444444-4444-4444-8444-444444444444",
      status: "verified",
      slug: "anna",
      about: "Торты ручной работы",
      applied_at: "2026-12-20T08:00:00Z",
      verified_at: "2026-12-21T08:00:00Z",
    },
  ],
  "/rest/v1/cities": [
    {
      id: "44444444-4444-4444-8444-444444444444",
      name: "Волгоград",
      timezone: "Europe/Volgograd",
    },
  ],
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
      customer_id: user.id,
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
  const search = new URL(req.url, "http://localhost").searchParams;
  if (path === "/rest/v1/rpc/apply_seller_with_status") {
    applicationSubmissions++;
    const submission = JSON.parse(body);
    assert.equal(submission.p_terms_version, "2026-12-13");
    data["/rest/v1/seller_tax_guides"] = [{ tax_status: submission.p_tax_status, step: "intro" }];
    data["/rest/v1/rpc/my_application"] = [
      {
        id: shop,
        city_id: submission.p_city,
        display_name: submission.p_name,
        slug: submission.p_slug,
        about: submission.p_about,
        status: "pending",
        applied_at: day,
        verified_at: null,
      },
    ];
    return res.end(JSON.stringify(shop));
  }
  if (path.endsWith("/save_seller_tax_guide")) {
    const next = JSON.parse(body);
    const previous = data["/rest/v1/seller_tax_guides"]?.[0];
    assert.equal(next.p_old_step, previous?.step ?? null);
    assert.equal(next.p_old_status, previous?.tax_status ?? null);
    data["/rest/v1/seller_tax_guides"] = [{ tax_status: next.p_status, step: next.p_step }];
    return res.end("true");
  }
  if (path.endsWith("my_customers") && (search.get("customer_id")?.startsWith("gt.") || search.get("or")?.includes("customer_id.gt.")))
    return res.end("[]");
  if (path.endsWith("save_customer")) {
    const p = JSON.parse(body);
    assert.equal(p.p_customer, user.id);
    data["/rest/v1/rpc/my_customers"][0].preferences = p.p_preferences;
    return res.end("true");
  }
  if (path.endsWith("my_recipe")) return res.end(JSON.stringify(saved));
  if (path.endsWith("save_recipe")) {
    const p = JSON.parse(body);
    assert.equal(p.p_item, item);
    assert.equal(p.p_actor, user.id);
    assert.equal(p.p_composition, "Вишня");
    assert.equal(p.p_allergens, "Молоко");
    assert.equal(p.p_confirm, true);
    saved = { ...p.p_data, confirmed: p.p_confirm };
    return res.end("true");
  }
  if (path.endsWith("audit_logs")) {
    audit = JSON.parse(body).action;
    return res.end("[]");
  }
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
  if ((path.endsWith("set_day_limit") || path.endsWith("set_day_override"))) {
    const { p_slots } = JSON.parse(body);
    data["/rest/v1/rpc/workshop_month"][25].slots = p_slots;
    res.end(JSON.stringify("ok"));
    return;
  }
  if (path.endsWith("move_order")) {
    const move = JSON.parse(body);
    const order = data["/rest/v1/inquiries"][0];
    order.stage = move.p_to;
    if (move.p_to === "quoted") {
      order.price_kopecks = move.p_price;
      order.terms = move.p_note;
    }
    res.end(JSON.stringify("ok"));
    return;
  }
  if (path.endsWith("update_seller_profile")) {
    const p = JSON.parse(body);
    const application = data["/rest/v1/rpc/my_application"][0];
    application.city_id = p.p_city;
    application.slug = p.p_slug;
    application.display_name = p.p_name;
    application.about = p.p_about;
    res.end(JSON.stringify("ok"));
    return;
  }
  if (path === "/rest/v1/inquiries" && req.method === "HEAD") {
    const stage = search.get("stage");
    const rows = data["/rest/v1/inquiries"].filter((row) => stage === "eq." + row.stage);
    res.setHeader("Content-Range", "0-0/" + rows.length);
    res.end();
    return;
  }
  let row = data[path] ?? [];
  if (path.endsWith("my_items") && search.has("id"))
    row = row.filter((r) => search.get("id") === "eq." + r.id);
  res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? row[0] : row));
});
await new Promise((r) => api.listen(54321, "127.0.0.1", r));
const env = {
  PATH: process.env.PATH,
  TZ: "UTC",
  SUPABASE_SERVICE_ROLE_KEY: "test-only",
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
  const cabinetUrl = app + "/seller/cabinet";
  const route = cabinetUrl + "?tab=";
  for (const [tab, phrase] of [
    ["orders", "Торт с вишней"],
    ["items", "Вишнёвый торт"],
    ["clients", "Алёна"],
    ["items&recipe=" + item, "Закрытая рецептура"],
    [calendar, "Заказов в день"],
    ["settings", "Публичные данные"],
  ]) {
    const res = await fetch(route + tab, { headers: { cookie: key + "=" + cookie } });
    const body = await res.text();
    console.log(tab, res.status, body.includes(phrase));
    assert.ok(body.includes(phrase));
    if (tab === "orders") assert.ok(body.includes("Новых запросов: 1"));
  }
  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: key, value: cookie, url: app }]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: app });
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

  const consentUrl = app + "/consent?to=%2Fseller%2Fcabinet";
  const consents = data["/rest/v1/user_consents"];
  const applications = data["/rest/v1/rpc/my_application"];
  const roles = data["/rest/v1/user_roles"];

  data["/rest/v1/user_consents"] = [];
  await page.goto(cabinetUrl);
  await expect(page).toHaveURL(consentUrl);
  console.log("cabinet redirects without consents");

  data["/rest/v1/user_consents"] = consents;
  data["/rest/v1/rpc/my_application"] = [];
  data["/rest/v1/user_roles"] = [{ role: "buyer" }];
  await page.goto(cabinetUrl, { waitUntil: "networkidle" });
  const submitApplication = page.getByRole("button", {
    name: "Принять условия и отправить заявку", exact: true,
  });
  const terms = page.getByRole("link", { name: /Условия для кондитера/ });
  await expect(submitApplication).toBeVisible();
  await expect(terms).toContainText("2026-12-13");
  await expect(terms).toHaveAttribute("href", "/legal/terms/2026-12-13#seller-terms");
  const [edition] = await Promise.all([context.waitForEvent("page"), terms.click()]);
  await expect(edition.locator("#seller-terms")).toContainText("Кондитер отвечает");
  await expect(edition.getByText(/Редакция 2026-12-13/)).toBeVisible();
  await edition.close();
  const taxStatus = page.getByLabel("Как вы сейчас работаете?");
  async function fillApplication() {
    await page.getByLabel("Название витрины").fill("Пирожные Анны");
    await page.getByLabel("Ссылка на витрину").fill("anna");
    await page.getByLabel("Город").selectOption({ label: "Волгоград" });
    await taxStatus.selectOption("none");
  }
  await fillApplication();
  data["/rest/v1/user_consents"] = consents.filter(
    ({ consent_type }) => consent_type !== "personal_data"
  );
  await Promise.all([
    page.waitForResponse(
      (response) => response.url() === cabinetUrl && response.request().method() === "POST"
    ),
    submitApplication.click(),
  ]);
  assert.equal(applicationSubmissions, 0, "missing consents must prevent apply_seller");
  await expect(page).toHaveURL(consentUrl);
  console.log("application redirects without both consents and does not call apply_seller");

  data["/rest/v1/user_consents"] = consents;
  await page.goto(cabinetUrl, { waitUntil: "networkidle" });
  await fillApplication();
  await submitApplication.click();
  await expect(page.getByText("Заявка на проверке.", { exact: true })).toBeVisible();
  assert.equal(applicationSubmissions, 1);
  await page.getByRole("button", { name: "Подходит ли мне?" }).click();
  const checks = page.locator("form").filter({ hasText: "Проверьте четыре условия" });
  await expect(checks.getByRole("combobox")).toHaveCount(4);
  for (const select of await checks.getByRole("combobox").all()) await select.selectOption("yes");
  await checks.getByRole("button", { name: "Посмотреть результат" }).click();
  await page.getByRole("button", { name: "Через Т‑Банк" }).click();
  await expect(page.getByRole("link", { name: "Оформить в Т‑Банке" })).toHaveAttribute("href", /^https:\/\/www\.tbank\.ru\//);
  await page.getByText("Хочу открыть счёт в Т‑Банке", { exact: true }).click();
  await expect(page.getByRole("link", { name: "Посмотреть тариф Black" })).toBeVisible();
  await page.getByRole("button", { name: "Ещё жду" }).click();
  await expect(page.getByRole("heading", { name: "Ожидаем вашего подтверждения" })).toBeVisible();
  const returning = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await returning.addCookies([{ name: key, value: cookie, url: app }]);
  const resumed = await returning.newPage();
  await resumed.goto(cabinetUrl);
  await expect(resumed.getByRole("heading", { name: "Ожидаем вашего подтверждения" })).toBeVisible();
  await resumed.getByRole("button", { name: "Сменить способ" }).click();
  await resumed.getByRole("button", { name: "Через ФНС" }).click();
  await expect(resumed.getByRole("link", { name: "Открыть «Мой налог»" })).toHaveAttribute("href", "https://lknpd.nalog.ru/");
  await resumed.getByRole("button", { name: "Да, я оформил самозанятость" }).click();
  await resumed.getByText("Статус и памятка кондитера", { exact: true }).click();
  await expect(resumed.getByText(/Вы указали, что применяете НПД/)).toBeVisible();
  await returning.close();
  data["/rest/v1/rpc/my_application"] = [{ ...applications[0], status: "rejected", about: null }];
  await page.goto(cabinetUrl, { waitUntil: "networkidle" });
  await taxStatus.selectOption("npd");
  // An old open form must never accept a newer edition on behalf of the applicant.
  await page.locator('input[name="terms_version"]').evaluate((input) => { input.value = "2026-01-01"; });
  await submitApplication.click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Обновите страницу");
  assert.equal(applicationSubmissions, 1);
  await page.reload({ waitUntil: "networkidle" });
  await taxStatus.selectOption("npd");
  await submitApplication.click();
  await expect(page.getByText("Заявка на проверке.", { exact: true })).toBeVisible();
  await expect(submitApplication).toHaveCount(0);
  assert.equal(applicationSubmissions, 2);
  console.log("seller reads the displayed edition, stale form is refused, resubmission accepts once");
  data["/rest/v1/user_roles"] = roles;
  data["/rest/v1/rpc/my_application"] = [
    {
      ...applications[0],
      status: "suspended",
      applied_at: "2026-12-20T21:30:00Z",
      verified_at: "2026-12-31T23:45:00Z",
    },
  ];
  await page.goto(cabinetUrl);
  assert.deepEqual(
    {
      applied: await page.locator('dt:text-is("Отправлена") + dd').textContent(),
      verified: await page.locator('dt:text-is("Подтверждена") + dd').textContent(),
    },
    { applied: "21.12.2026", verified: "01.01.2027" },
    "application dates must use Moscow time even on a UTC server"
  );
  console.log("application dates use Moscow time on a UTC server");
  data["/rest/v1/rpc/my_application"] = applications;

  const activeCities = data["/rest/v1/cities"];
  const statusNotice = page.getByText(/^Витрина подтверждена\./);
  const storefrontLink = page.locator('a[href="/catalog/anna"]');

  data["/rest/v1/user_roles"] = [{ role: "buyer" }];
  await page.goto(cabinetUrl);
  const withoutSellerRole = await statusNotice.textContent();
  await expect(storefrontLink).toBeVisible();
  data["/rest/v1/user_roles"] = roles;

  data["/rest/v1/cities"] = [];
  await page.goto(cabinetUrl);
  const inactiveCity = await statusNotice.textContent();
  await expect(page.getByText("Отправлена", { exact: true })).toBeVisible();
  assert.equal(await storefrontLink.count(), 0, "inactive city must not link to the storefront");
  data["/rest/v1/cities"] = activeCities;

  const unavailable = "Витрина подтверждена. Рабочий кабинет недоступен.";
  assert.deepEqual(
    { withoutSellerRole, inactiveCity },
    {
      withoutSellerRole: unavailable + " Вашей учётной записи не назначена роль кондитера.",
      inactiveCity: unavailable + " Город витрины неактивен или недоступен.",
    }
  );
  console.log("verified storefront explains why the seller cabinet is unavailable");

  for (const tab of [
    calendar,
    "clients",
    "clients&client=" + user.id,
    "items&recipe=" + item,
    "items",
    "orders",
    "settings",
  ]) {
    await page.goto(route + tab, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log("mobile", tab, { overflow });
    assert.ok(!overflow);
    if (tab.startsWith("calendar")) {
      await page.getByLabel("Заказов в день", { exact: true }).fill("3");
      await page.getByText("Сохранить лимит").click();
      await page.getByText("Сохранено", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/rpc/workshop_month"][25].slots, 3);
    }
    if (tab.startsWith("clients&")) {
      await page.getByText("Торт с вишней", { exact: true }).waitFor();
      await page.getByLabel("Предпочтения", { exact: true }).fill("Больше вишни");
      await page.getByRole("button", { name: "Сохранить карточку" }).click();
      await page.getByText("Сохранено", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/rpc/my_customers"][0].preferences, "Больше вишни");
      const csv = await context.request.get(app + "/seller/cabinet/customers");
      assert.equal(csv.status(), 200);
      assert.match(await csv.text(), /Больше вишни/);
      assert.equal(audit, "customers.exported");
    }
    if (tab.startsWith("items&")) {
      await page.getByRole("button", { name: /Добавить ингредиент/ }).click();
      for (const [label, value] of [
        ["Название", "Вишня"],
        ["Масса, г", "300"],
        ["Цена, ₽/кг", "150,50"],
        ["Выход готовой партии, г", "200"],
        ["Способ приготовления", "Секрет"],
        ["Дополнительные аллергены через запятую", "Молоко"],
      ]) {
        await page.getByLabel(label, { exact: true }).fill(value);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.emulateMedia({ media: "print" });
      assert.ok(await page.getByLabel("Способ приготовления").isHidden());
      assert.equal(await page.locator("#product-label").count(), 0);
      await page.emulateMedia({ media: "screen" });
      await page.getByRole("checkbox", { name: /Я проверил/ }).check();
      await page.getByRole("button", { name: "Сохранить рецептуру" }).click();
      await page.getByRole("button", { name: "Печать этикетки" }).waitFor();
      assert.equal(saved.method, "Секрет");
      await page.emulateMedia({ media: "print" });
      assert.ok(await page.locator("#product-label").isVisible());
      assert.ok(await page.getByLabel("Способ приготовления").isHidden());
      await page.emulateMedia({ media: "screen" });
      await page.getByLabel("Масса, г", { exact: true }).fill("400");
      assert.ok(!(await page.getByRole("checkbox", { name: /Я проверил/ }).isChecked()));
      await page.goto(route + "items");
      await page.getByRole("link", {name:"Посчитать цену и скидку"}).click();
      await expect(page.getByRole("heading", {name:"Цена и скидка на своём рецепте"})).toBeVisible();
      await expect(page.getByRole("textbox", {name:"Продукт",exact:true})).toHaveValue("Вишня");
      await page.getByLabel("Вес одного изделия, г").fill("100");
      await expect(page.getByRole("status")).toContainText("на одно изделие — 22,58 ₽");
      await expect(page.getByLabel("Цена для покупателя, ₽")).toHaveValue("1000,5");
      await page.getByLabel("Время работы, часы").fill("1");
      await page.getByLabel("Оплата своего часа, ₽").fill("400");
      await expect(page.getByText(/Со скидкой — 441,85 ₽/)).toBeVisible();
      await page.getByLabel("Стоимость килограмма, ₽").fill("");
      await expect(page.getByRole("status")).toContainText("Добавьте цену за килограмм: Вишня");
      assert.equal(saved.lines[0].rubKg, "150,50");
      await page.reload();
      await expect(page.getByLabel("Вес одного изделия, г")).toHaveValue("100");
      await expect(page.getByLabel("Время работы, часы")).toHaveValue("1");
      await expect(page.getByLabel("Стоимость килограмма, ₽")).toHaveValue("");
      const ownerDrafts = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("lakomio.first-order.v1.private.")));
      assert.equal(ownerDrafts.length, 2);
      saved.lines[0].rubKg = "200";
      await page.reload();
      await expect(page.getByRole("alert").filter({hasText:"Сохранённый учебный расчёт устарел"})).toBeVisible();
      await expect(page.getByLabel("Скидка покупателю, %")).toBeDisabled();
      page.once("dialog", dialog=>dialog.accept());
      await page.getByRole("button",{name:"Обновить из рецептуры"}).click();
      await expect(page.getByLabel("Стоимость килограмма, ₽")).toHaveValue("200");
      await expect(page.getByLabel("Время работы, часы")).toHaveValue("1");
      await page.getByLabel("Вес одного изделия, г").fill("100");
      await expect(page.getByRole("status").filter({hasText:"на одно изделие"})).toContainText("30 ₽");
      await page.getByRole("link", {name:"К завершению практикума"}).click();
      await expect(page.getByRole("heading", {name:"Перед настоящим заказом"})).toBeInViewport();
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
      const offer = page.getByRole("button", { name: "Записать предложение", exact: true });
      await page.screenshot({ path: "/tmp/lakomio-app-workshop-mobile.png", fullPage: true });
      await offer.click();
      const sheet = page.getByRole("dialog", { name: "Записать предложение" });
      await sheet.waitFor();
      await page.evaluate(() =>
        Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})))
      );
      await page.screenshot({ path: "/tmp/lakomio-app-workshop-panel.png" });

      assert.equal(
        await sheet.evaluate((node) => getComputedStyle(node).animationDuration),
        "0.25s"
      );
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden" });
      assert.equal(await offer.evaluate((node) => node === document.activeElement), true);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await offer.click();
      await sheet.waitFor();
      assert.equal(await sheet.evaluate((node) => getComputedStyle(node).animationName), "none");
      await page.getByRole("button", { name: "Закрыть", exact: true }).click();
      await sheet.waitFor({ state: "hidden" });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await offer.click();
      await sheet.waitFor();
      await sheet.getByLabel("Цена, ₽").fill("4800");
      await sheet.getByLabel("Условия предложения").fill("Торт с вишней, выдача в 15:00.");
      await sheet.getByRole("button", { name: "Записать предложение", exact: true }).click();
      await sheet.waitFor({ state: "hidden" });
      await page.getByText("Цена предложена", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/inquiries"][0].price_kopecks, 480000);
      await expect(page.getByText("Помочь с чеком", { exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Подтвердить заказ", exact: true }).click();
      const confirmation = page.getByRole("dialog", { name: "Подтвердить заказ" });
      await confirmation.getByRole("checkbox").check();
      await confirmation.getByRole("button", { name: "Подтвердить заказ" }).click();
      await page.getByText("Помочь с чеком", { exact: true }).click();
      await page.getByLabel("Сколько уже заплатил клиент").fill("1000,50");
      await page.getByLabel("Кто заплатил?").selectOption("business");
      await expect(page.getByText(/Запросите у покупателя ИНН/)).toBeVisible();
      await page.getByRole("button", { name: "Скопировать описание и сумму" }).click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "Торт с вишней — 1 000,50 ₽");

      await page.getByText("Торт с вишней, выдача в 15:00.", { exact: true }).waitFor();
    }
    if (tab === "settings") {
      await page.getByRole("button", { name: "Скопировать ссылку" }).click();
      await page.getByRole("button", { name: "Скопировано" }).waitFor();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        app + "/catalog/anna"
      );
      await page.getByLabel("Название витрины").fill("Пирожные Анны NEW");
      await page.getByLabel("Ссылка на витрину").fill("anna-new");
      await page.getByLabel("О себе").fill("Новое описание");
      await page.getByRole("button", { name: "Сохранить", exact: true }).click();
      await page.getByText("Сохранено", { exact: true }).waitFor();
      assert.equal(data["/rest/v1/rpc/my_application"][0].slug, "anna-new");
      assert.equal(data["/rest/v1/rpc/my_application"][0].display_name, "Пирожные Анны NEW");
      assert.equal(data["/rest/v1/rpc/my_application"][0].about, "Новое описание");
    }
  }
  assert.deepEqual(browserErrors, [], "browser errors: " + browserErrors.join("; "));
  console.log("browser passed");
} finally {
  await browser?.close();
  child.kill();
  api.close();
}
