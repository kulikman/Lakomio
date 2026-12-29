import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const sellerId = "10000000-0000-4000-8000-000000000002";
const cityId = "44444444-4444-4444-8444-444444444444";
const buyerId = "00000000-0000-4000-8000-000000000003";
const app = "http://127.0.0.1:34297";
const key = "sb-127-auth-token";
const buyerAuth = {
  user: { id: buyerId, aud: "authenticated", role: "authenticated", phone: "+79990000003" },
  access_token: "buyer-test",
  refresh_token: "buyer-test",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
};
const buyerCookie = "base64-" + Buffer.from(JSON.stringify(buyerAuth)).toString("base64url");

const seller = {
  id: sellerId,
  slug: "anna",
  city_id: cityId,
  display_name: "Пирожные Анны",
  about: "Торты ручной работы на заказ",
  status: "verified",
};
const city = { id: cityId, name: "Волгоград", timezone: "Europe/Volgograd", active: true };
const products = Array.from({ length: 21 }, (_, index) => {
  const id = `66666666-6666-4666-8666-${String(index + 1).padStart(12, "0")}`;
  const photoId = `77777777-7777-4777-8777-${String(index + 1).padStart(12, "0")}`;
  return {
    id,
    seller_id: sellerId,
    slug: `cake-${index + 1}`,
    title: `Вишнёвый торт ${index + 1}`,
    description: "Торт с вишней, шоколадом и сливками ручной работы",
    price_kopecks: 250050,
    currency: "RUB",
    weight_grams: 1200,
    portions: 8,
    lead_time_hours: 24,
    diet_tags: index === 0 ? ["vegan"] : [],
    status: "published",
    published_at: "2026-12-21T10:00:00Z",
    created_at: "2026-12-21T09:00:00Z",
    updated_at: "2026-12-21T09:00:00Z",
    sellers: {
      id: sellerId,
      city_id: cityId,
      slug: seller.slug,
      display_name: seller.display_name,
      status: "verified",
    },
    product_photos: [
      {
        id: photoId,
        managed: true,
        storage_path: `products/${id}/${photoId}.webp`,
        alt: "Торт с вишней",
        position: 0,
      },
    ],
  };
});
const inactiveCity = { ...city, id: "44444444-4444-4444-8444-444444444445", active: false };
const inactiveSeller = {
  ...seller,
  id: "10000000-0000-4000-8000-000000000003",
  city_id: inactiveCity.id,
  slug: "inactive-shop",
};
const inactiveProduct = {
  ...products[0],
  id: "66666666-6666-4666-8666-000000000022",
  seller_id: inactiveSeller.id,
  title: "Торт из неактивного города",
  published_at: "2026-12-22T10:00:00Z",
  sellers: inactiveSeller,
  product_photos: [],
};
const publicCities = [city, inactiveCity].filter((row) => row.active);
const productPhotos = products.map((product) => ({
  id: product.product_photos[0].id,
  product_id: product.id,
  managed: true,
  storage_path: product.product_photos[0].storage_path,
  alt: product.product_photos[0].alt,
  position: 0,
}));
const labels = [
  {
    product_id: products[0].id,
    composition: "Вишня, сливки",
    allergens: "Молоко",
    nutrition: { kcal: 320, protein: 5, fat: 14, carbs: 40 },
  },
];

function parseList(value) {
  if (!value) return null;
  if (value.startsWith("in.(")) {
    return value
      .slice(4, -1)
      .split(",")
      .map((item) => item.replace(/^"|"$/g, ""));
  }
  if (value.startsWith("eq.")) return [value.slice(3)];
  return null;
}

function filterRows(rows, search) {
  let result = [...rows];
  for (const [field, value] of search.entries()) {
    if (["select", "order", "offset", "limit", "columns"].includes(field)) continue;
    if (value.startsWith("eq.")) {
      result = result.filter((row) => String(row[field]) === value.slice(3));
    } else if (value.startsWith("in.")) {
      const allowed = parseList(value) ?? [];
      result = result.filter((row) => allowed.includes(String(row[field])));
    }
  }
  return result;
}

function paginate(rows, search) {
  const offset = Number.parseInt(search.get("offset") ?? "0", 10) || 0;
  const limit = Number.parseInt(search.get("limit") ?? "100", 10) || 100;
  return rows.slice(offset, offset + limit);
}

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
  const send = (value, status = 200) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(value));
  };
  const sendRows = (rows) => {
    if (req.headers.accept?.includes("vnd.pgrst.object+json")) {
      return send(rows[0] ?? null, rows[0] ? 200 : 406);
    }
    return send(rows);
  };

  if (path.startsWith("/storage/v1/object/")) {
    res.setHeader("Content-Type", "image/webp");
    return res.end(
      Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vuUAAA=", "base64")
    );
  }
  if (path === "/auth/v1/user") {
    if (req.headers.authorization === "Bearer buyer-test") {
      return send({
        id: buyerId,
        aud: "authenticated",
        role: "authenticated",
        phone: "+79990000003",
      });
    }
    return send({ message: "no session" }, 401);
  }
  if (path === "/rest/v1/user_roles") return send([{ role: "buyer" }]);
  if (path === "/rest/v1/user_consents") {
    return send(
      ["terms", "personal_data"].map((consent_type) => ({
        consent_type,
        document_version: "2026-12-13",
      }))
    );
  }
  if (["/rest/v1/shop_options", "/rest/v1/shop_fulfillment", "/rest/v1/storefront_orders", "/rest/v1/shop_reviews"].includes(path)) return sendRows([]);
  if (path === "/rest/v1/rpc/public_shop_reviews") return send({count:0,rating:null,photoCount:0,videoCount:0,products:[],rows:[]});
  if (path === "/rest/v1/rpc/catalog_shop_options") return send([]);
  if (path === "/rest/v1/products") {
    // Model the public cities policy at the embedded join, before applying the range.
    const select = search.get("select") ?? "";
    let rows = [inactiveProduct, ...products];
    if (select.includes("sellers!inner(") && select.includes("cities!inner(")) {
      rows = rows.filter((product) =>
        publicCities.some((row) => row.id === product.sellers.city_id)
      );
    }
    return sendRows(paginate(filterRows(rows, search), search));
  }
  if (path === "/rest/v1/product_photos") {
    return sendRows(filterRows(productPhotos, search));
  }
  if (path === "/rest/v1/product_labels") return sendRows(filterRows(labels, search));
  if (path === "/rest/v1/sellers") return sendRows(filterRows([seller, inactiveSeller], search));
  if (path === "/rest/v1/cities") return sendRows(filterRows(publicCities, search));
  if (path === "/rest/v1/profiles")
    return sendRows(filterRows([{ id: buyerId, display_name: "Алёна" }], search));
  console.log("unexpected request");
  return send({ message: "unexpected" }, 404);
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
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "34297"],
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
  for (const [path, phrases] of [
    [
      "/",
      [
        "Пирожные и выпечка",
        "Как это работает",
        "Новые работы",
        "Вишнёвый торт 1",
        "Откройте свою витрину",
        "© 2026 Lakomio",
      ],
    ],
    [
      "/catalog",
      ["Какое изделие вы ищете?", "Вишнёвый торт 1", "Заявлено кондитером", "/catalog?page=2"],
    ],
    ["/seller/school", ["Школа кондитера", "Программа курса", "/seller/school/vitrina"]],
    ["/seller/school/pervyi-zakaz", ["Мой первый заказ", "Учебный чек", "Проверить скидку"]],
    ["/catalog?page=abc", ["Вишнёвый торт 1"]],
    ["/catalog?page=2&tag=vegan", ["Вишнёвый торт 21", "tag=vegan"]],
    [
      "/catalog/anna",
      [
        "Пирожные Анны",
        "Торт или особенное изделие на заказ",
        "Войти для отправки запроса",
        "Пирожные Анны — кондитер · Волгоград",
      ],
    ],
    [
      "/seller",
      ["Что в кабинете", "Кому подходит и правила", "Как проходит проверка?", "/seller/cabinet"],
    ],
    [
      "/legal/terms",
      ["Пользовательское соглашение", "2026-12-13", "Статус документа", "/legal/personal-data"],
    ],
    [
      "/legal/personal-data",
      ["Какие данные обрабатываются", "Передача телефона кондитеру", "согласию"],
    ],
    ["/login", ["Вход по телефону", "/legal/terms", "/legal/personal-data"]],
  ]) {
    const res = await fetch(app + path);
    const html = await res.text();
    console.log(path, res.status);
    assert.equal(res.status, 200, path);
    for (const phrase of phrases) assert.ok(html.includes(phrase), path + " missing " + phrase);
    assert.ok(html.includes("© 2026 Lakomio"), path + " missing footer");
    if (path === "/" || path.startsWith("/catalog")) {
      assert.ok(
        !html.includes(inactiveProduct.title),
        path + " shows a product from an inactive city"
      );
    }
    if (path.startsWith("/catalog?page=2")) {
      assert.ok(
        !html.includes(">Вишнёвый торт 20<"),
        "an inactive product shifted the page boundary"
      );
    }
  }

  const missing = await fetch(app + "/no-such-page");
  const missingBody = await missing.text();
  assert.ok(missing.status === 404 || missingBody.includes("Страница не найдена"));
  assert.ok(missingBody.includes("Страница не найдена"));
  for (const slug of ["unknown-shop", inactiveSeller.slug]) {
    const hiddenShop = await fetch(app + "/catalog/" + slug);
    assert.ok(
      (await hiddenShop.text()).includes("Страница не найдена"),
      slug + " storefront is visible"
    );
  }

  const sitemap = await (await fetch(app + "/sitemap.xml")).text();
  assert.ok(sitemap.includes("/legal/terms"));
  assert.ok(sitemap.includes("/legal/personal-data"));

  const buyerHeaders = { cookie: key + "=" + buyerCookie };
  const loginRedirect = await fetch(app + "/login?to=/catalog", {
    headers: buyerHeaders,
    redirect: "manual",
  });
  const loginBody = await loginRedirect.text();
  assert.ok(loginRedirect.headers.get("location") === "/account" || loginBody.includes("/account"));

  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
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

  await page.goto(app + "/", { waitUntil: "networkidle" });
  assert.equal(
    await page
      .locator("html")
      .evaluate((node) => getComputedStyle(node).getPropertyValue("--primary").trim()),
    "#852e42"
  );

  assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  const menuToggle = page.locator('button[aria-controls="mobile-navigation"]');
  const body = page.locator("body");
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("dialog", { name: "Меню сайта" }).waitFor();
  assert.equal(await menuToggle.getAttribute("aria-expanded"), "true");
  assert.equal(
    await page
      .locator("#mobile-navigation")
      .evaluate((node) => getComputedStyle(node).animationDuration),
    "0.25s"
  );

  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Меню сайта" }).waitFor({ state: "detached" });
  assert.equal(await menuToggle.getAttribute("aria-expanded"), "false");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    "Открыть меню"
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("dialog", { name: "Меню сайта" }).waitFor();
  assert.equal(
    await page
      .locator("#mobile-navigation")
      .evaluate((node) => getComputedStyle(node).animationName),
    "none"
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator("#mobile-navigation").waitFor({ state: "detached" });
  await expect(body).not.toHaveCSS("overflow", "hidden");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("link", { name: "Десерты" }).last().click();
  await page.waitForURL("**/catalog");

  const menuDialog = page.getByRole("dialog", { name: "Меню сайта" });
  for (const [navigate, path] of [
    [() => page.goBack(), "/"],
    [() => page.goForward(), "/catalog"],
  ]) {
    await page.getByRole("button", { name: "Открыть меню" }).click();
    await expect(menuDialog).toBeVisible();
    await expect(body).toHaveCSS("overflow", "hidden");
    await navigate();
    await page.waitForURL(app + path);
    await menuDialog.waitFor({ state: "detached" });
    await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
    await expect(body).not.toHaveCSS("overflow", "hidden");
  }
  await page.goBack();
  await page.getByRole("heading", { name: /Пирожные и выпечка/ }).waitFor();
  await expect(menuToggle).toHaveAttribute("aria-expanded", "false");

  for (const path of [
    "/",
    "/catalog",
    "/catalog/anna",
    "/seller",
    "/legal/terms",
    "/legal/personal-data",
    "/login",
  ]) {
    await page.goto(app + path, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log("mobile", path, { overflow });
    assert.ok(!overflow, path + " horizontal overflow");
    assert.ok((await page.getByRole("contentinfo").innerText()).includes("© 2026 Lakomio"));

    if (["/", "/catalog", "/catalog/anna"].includes(path)) {
      const photo = page.locator('img[alt="Торт с вишней"]').first();
      await photo.scrollIntoViewIfNeeded();
      await expect.poll(() => photo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    }

    if (path === "/seller") {
      const question = page.getByText("Как проходит проверка?", { exact: true });
      const faqItem = page
        .getByRole("region", { name: "Частые вопросы" })
        .locator("details")
        .filter({ has: question });
      const summary = faqItem.locator("summary");
      const answer = faqItem.getByText("модератор проверяет данные витрины");
      await expect(faqItem).toHaveJSProperty("open", false);
      // The sticky header can cover a summary that is already inside the viewport.
      await summary.evaluate((element) =>
        element.scrollIntoView({ block: "center", behavior: "instant" })
      );
      await summary.click();
      await expect(faqItem).toHaveJSProperty("open", true);
      await expect(answer).toBeVisible();
      console.log("seller FAQ opens after click");
    }
  }
  await page.goto(app + "/seller");
  await page.getByRole("link", { name: /Школа кондитера · от первой/ }).click();
  await page.getByRole("link", { name: "Начать с первого урока" }).click();
  const schoolSlugs = ["vitrina", "samozanyatost", "schet", "cena", "pervyi-chek", "uchet", "prodvizhenie", "rost"];
  for (const [index, slug] of schoolSlugs.entries()) {
    await page.waitForURL(app + "/seller/school/" + slug);
    await expect(page.getByText(`Урок ${index + 1} из 8`)).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug);
    if (slug === "cena") {
      const calculator = page.getByRole("region", { name: "Калькулятор цены на НПД" });
      await expect(calculator.getByText("480 ₽", { exact: true })).toBeVisible();
      await expect(calculator.getByText("2 500 ₽", { exact: true })).toBeVisible();
      await calculator.getByLabel("Кто покупает").selectOption("6");
      await expect(calculator.getByText("420 ₽", { exact: true })).toBeVisible();
      const hours = calculator.getByLabel("Время работы, часы");
      await hours.fill("");
      await expect(hours).toHaveAttribute("aria-invalid", "true");
      await hours.fill("1,5");
      await expect(calculator.getByText("600 ₽", { exact: true })).toBeVisible();
      await calculator.getByLabel("Расходы на один заказ, ₽").fill("3000");
      await expect(calculator.getByText("−780 ₽", { exact: true })).toBeVisible();
      await page.getByRole("link", { name: "Все уроки" }).click();
      await page.waitForURL(app + "/seller/school");
      await page.reload();
      await page.getByRole("link", { name: "Продолжить · Посчитать цену торта" }).click();
    }
    await page.getByRole("navigation", { name: "Навигация по курсу" }).getByRole("link").first().click();
  }
  await expect(page.getByRole("heading", { name: "Программа курса" })).toBeVisible();
  await page.getByRole("link", { name: "Начать практикум" }).click();
  await expect(page.getByRole("heading", { name: "Мой первый заказ" })).toBeVisible();
  await expect(page.getByRole("button",{name:"Скачать черновик"})).toBeVisible();
  await expect(page.getByText("0 ₽", { exact: true })).toBeVisible();
  await page.getByLabel("Покупатель перевёл аванс 1 000 ₽").check();
  await expect(page.getByText("40 ₽ до вычета", { exact: true })).toBeVisible();
  await page.getByLabel("Мама подарила 1 000 ₽").check();
  await expect(page.getByText("0 ₽ по НПД")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Мама подарила 1 000 ₽")).toBeChecked();
  await page.getByLabel("Сумма учебного чека").selectOption("3000");
  await page.getByRole("button", { name: "Создать учебный чек" }).click();
  await page.getByLabel("Почему аннулируете чек?").selectOption("refund");
  await page.reload();
  await expect(page.getByLabel("Почему аннулируете чек?")).toHaveValue("refund");
  await page.getByRole("button", { name: "Аннулировать учебный чек" }).click();
  await expect(page.locator("#receipt-section").getByRole("alert")).toContainText("Клиент оставил аванс");
  await page.getByLabel("Почему аннулируете чек?").selectOption("error");
  await page.getByRole("button", { name: "Аннулировать учебный чек" }).click();
  await page.getByLabel("Сумма учебного чека").selectOption("1000");
  await page.getByRole("button", { name: "Создать исправленный учебный чек" }).click();
  await expect(page.getByText(/8 июня · аванс за медовик · 1 000 ₽/)).toBeVisible();
  const changes = page.getByRole("region", {name:"После аванса"});
  const scenario = changes.getByLabel("Что произошло с заказом?");
  await changes.getByLabel("Сколько доплатил клиент, ₽?").fill("3000");
  await changes.getByRole("button", {name:"Получить доплату и создать учебный чек"}).click();
  await expect(changes.getByRole("alert")).toContainText("не больше остатка");
  await changes.getByLabel("Сколько доплатил клиент, ₽?").fill("500");
  await changes.getByRole("button", {name:"Получить доплату и создать учебный чек"}).click();
  await expect(changes.getByRole("list",{name:"Чеки на промежуточные платежи"}).getByRole("listitem")).toHaveCount(1);
  await page.reload();
  await changes.getByLabel("Сколько доплатил клиент, ₽?").fill("1500");
  await changes.getByRole("button", {name:"Получить доплату и создать учебный чек"}).click();
  await expect(changes.getByRole("status")).toContainText("Чеки на аванс и доплаты вместе — 3 000 ₽");
  await changes.locator("summary").click();
  await changes.getByRole("button",{name:"Подтвердить учебный возврат 3 000 ₽"}).click();
  await page.reload();
  for(let i=0;i<3;i++) await changes.getByRole("button",{name:/^Аннулировать учебный чек №/}).first().click();
  await expect(changes.getByRole("status")).toContainText("Доход по заказу — 0 ₽");
  await scenario.selectOption("change");
  await changes.getByLabel("Сколько доплатил клиент, ₽?").fill("1500");
  await changes.getByRole("button", {name:"Получить доплату и создать учебный чек"}).click();
  await expect(changes.getByRole("status")).toContainText("Чеки на аванс и доплаты вместе — 2 500 ₽");
  await changes.getByLabel("Новая цена, согласованная с клиентом").selectOption("80000");
  await changes.getByRole("button", {name:"Подтвердить учебный возврат 200 ₽"}).click();
  await changes.getByRole("button", {name:"Аннулировать исходный учебный чек"}).click();
  await changes.getByRole("button", {name:"Создать заменяющий учебный чек"}).click();
  await expect(changes.getByRole("status")).toContainText("Доплата не требуется");
  await scenario.selectOption("partial");
  await changes.getByRole("button", {name:"Подтвердить учебный возврат 300 ₽"}).click();
  await page.reload();
  await changes.getByRole("button", {name:"Аннулировать исходный учебный чек"}).click();
  await changes.getByRole("button", {name:"Создать заменяющий учебный чек"}).click();
  await expect(changes.getByText(/Действующий чек на аванс — 700 ₽/)).toBeVisible();
  await changes.getByLabel("Сколько доплатил клиент, ₽?").fill("2000");
  await changes.getByRole("button", {name:"Получить доплату и создать учебный чек"}).click();
  await expect(changes.getByRole("status")).toContainText("Чеки на аванс и доплаты вместе — 2 700 ₽");
  await page.getByRole("button",{name:"Начать пример заново"}).click();
  await page.getByLabel("Сумма учебного чека").selectOption("1000");
  await page.getByRole("button",{name:"Создать учебный чек"}).click();
  await expect(scenario).toHaveValue("payment");
  await expect(changes.getByLabel("Сколько доплатил клиент, ₽?")).toHaveValue("");
  await page.getByRole("button", { name: "А если я вернул весь аванс?" }).click();
  await expect(page.getByText(/По этому авансу остаётся 0 ₽ дохода/)).toBeVisible();
  await expect(page.getByText("Остаток без скидки — 480 ₽. Со скидкой — 192 ₽.", {exact:true})).toBeVisible();
  await page.getByLabel("На чём посчитать цену?").selectOption("own");
  const pricing = page.locator("#pricing");
  await page.setViewportSize({ width: 320, height: 740 });
  await pricing.getByRole("textbox", { name: "Продукт", exact: true }).fill("И".repeat(90));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "long ingredient name overflows a narrow phone");
  await pricing.getByRole("textbox", { name: "Продукт", exact: true }).fill("Вишня");
  await expect(pricing.getByRole("status")).toContainText("Добавьте цену за килограмм: Вишня");
  await pricing.getByLabel("На партию, г", {exact:true}).fill("1000");
  await pricing.getByLabel("Стоимость килограмма, ₽").fill("900");
  await pricing.getByLabel("Вес всей готовой партии, г").fill("1000");
  await pricing.getByLabel("Вес одного изделия, г").fill("500");
  await expect(pricing.getByRole("status")).toContainText("на одно изделие — 450 ₽");
  const ownCalc = pricing.getByRole("region", {name:"Калькулятор цены на НПД"});
  await ownCalc.getByLabel("Цена для покупателя, ₽").fill("1000");
  await ownCalc.getByLabel("Время работы, часы").fill("1");
  await ownCalc.getByLabel("Оплата своего часа, ₽").fill("400");
  await expect(ownCalc.getByText("Остаток без скидки — 110 ₽. Со скидкой — 14 ₽.")).toBeVisible();
  const discount = ownCalc.getByLabel("Скидка покупателю, %");
  await discount.fill("50");
  await expect(ownCalc.getByText("Скидка не применена. Введите от 0 до 11,45%.")).toBeVisible();
  await expect(discount).toHaveAttribute("aria-invalid", "true");
  await expect(ownCalc.getByText(/Цена со скидкой/)).toHaveCount(0);
  await discount.fill("11,45");
  await expect(ownCalc.getByText("Цена со скидкой — 885,50 ₽.")).toBeVisible();
  await discount.fill("10");
  const extra = ownCalc.getByLabel("Дополнительно на одно изделие, ₽");
  await extra.fill("14");
  await expect(ownCalc.getByText(/Со скидкой — 0 ₽\./)).toBeVisible();
  await ownCalc.getByLabel("Кто покупает").selectOption("6");
  await expect(ownCalc.getByText(/Скидка не применена/)).toBeVisible();
  await ownCalc.getByLabel("Кто покупает").selectOption("4");
  await extra.fill("110");
  await expect(discount).toBeDisabled();
  await expect(ownCalc.getByText("При этой цене скидка недоступна.")).toBeVisible();
  await extra.fill("150");
  await expect(ownCalc.getByText(/Исходная цена ниже минимума/)).toBeVisible();
  await expect(ownCalc.getByText(/Цена со скидкой/)).toHaveCount(0);
  await ownCalc.locator("summary").click();
  for (const [label,value] of [
    ["Коробка, подложка и упаковка, ₽","40"], ["Доставка за ваш счёт, ₽","20"],
    ["Электричество, вода и газ, ₽","10"], ["Потери и расходные материалы, ₽","5"],
    ["Оборудование и помещение, ₽","10"], ["Комиссия банка или площадки, ₽","5"],
  ]) await ownCalc.getByLabel(label,{exact:true}).fill(value);
  await extra.fill("0");
  await expect(ownCalc.getByText("Все расходы на изделие").locator("..")).toContainText("540 ₽");
  await page.getByRole("button",{name:"Начать пример заново"}).click();
  await page.getByLabel("Сумма учебного чека").selectOption("1000");
  await page.getByRole("button",{name:"Создать учебный чек"}).click();
  for(const amount of ["500","1500"]) {
    await changes.getByLabel("Сколько доплатил клиент, ₽?").fill(amount);
    await changes.getByRole("button",{name:"Получить доплату и создать учебный чек"}).click();
  }
  await changes.locator("summary").click();
  await changes.getByRole("button",{name:"Подтвердить учебный возврат 3 000 ₽"}).click();
  for(let i=0;i<3;i++)await changes.getByRole("button",{name:/^Аннулировать учебный чек №/}).first().click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button",{name:"Скачать черновик"}).click();
  const archive = await downloadPromise;
  const archivePath = await archive.path();
  assert.ok(archivePath);
  const secondDevice = await browser.newContext({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
  const secondPage = await secondDevice.newPage();
  await secondPage.goto(app + "/seller/school/pervyi-zakaz");
  await expect(secondPage.getByLabel("Загрузить черновик")).toBeEnabled();
  await secondPage.getByLabel("Загрузить черновик").setInputFiles(archivePath);
  await expect(secondPage.getByLabel("На чём посчитать цену?")).toHaveValue("sample");
  await secondPage.getByRole("button",{name:"Заменить текущий черновик"}).click();
  await expect(secondPage.getByLabel("На чём посчитать цену?")).toHaveValue("own");
  await expect(secondPage.getByRole("textbox",{name:"Продукт",exact:true})).toHaveValue("Вишня");
  await expect(secondPage.getByRole("region",{name:"После аванса"}).getByRole("status")).toContainText("Доход по заказу — 0 ₽");
  await secondPage.reload();
  await expect(secondPage.locator("#pricing").getByRole("region",{name:"Калькулятор цены на НПД"}).getByLabel("Коробка, подложка и упаковка, ₽")).toHaveValue("40");
  await secondPage.getByLabel("Загрузить черновик").setInputFiles({name:"broken.json",mimeType:"application/json",buffer:Buffer.from('{"wrong":true}')});
  await expect(secondPage.getByRole("status").filter({hasText:"Не удалось прочитать черновик"})).toBeVisible();
  await expect(secondPage.getByRole("textbox",{name:"Продукт",exact:true})).toHaveValue("Вишня");
  await secondPage.getByRole("textbox",{name:"Продукт",exact:true}).fill("Черновик на телефоне");
  await secondPage.getByLabel("Загрузить черновик").setInputFiles(archivePath);
  await secondPage.evaluate(()=>{
    const original=Storage.prototype.setItem;
    let writes=0;
    Storage.prototype.setItem=function(key,value){
      if(key.startsWith("lakomio.first-order.v1.public.") && ++writes===3)throw new DOMException("Full","QuotaExceededError");
      return original.call(this,key,value);
    };
  });
  await secondPage.getByRole("button",{name:"Заменить текущий черновик"}).click();
  await expect(secondPage.getByRole("status").filter({hasText:"Не удалось сохранить загруженный черновик"})).toBeVisible();
  await expect(secondPage.getByRole("textbox",{name:"Продукт",exact:true})).toHaveValue("Черновик на телефоне");
  await secondDevice.close();
  await page.getByRole("link", {name:"Подвести итог ↓"}).click();
  await expect(page.getByRole("link",{name:"Продолжить · Итог"})).toHaveAttribute("href","#finish");
  await page.reload();
  await expect(page.getByRole("link",{name:"Продолжить · Итог"})).toBeVisible();
  await expect(page.getByLabel("На чём посчитать цену?")).toHaveValue("own");
  await expect(pricing.getByRole("textbox",{name:"Продукт",exact:true})).toHaveValue("Вишня");
  await expect(ownCalc.getByLabel("Коробка, подложка и упаковка, ₽")).toHaveValue("40");
  const reopened = await context.newPage();
  await reopened.goto(app + "/seller/school/pervyi-zakaz");
  await expect(reopened.getByLabel("На чём посчитать цену?")).toHaveValue("own");
  await expect(reopened.getByRole("link",{name:"Продолжить · Итог"})).toBeVisible();
  await reopened.getByRole("link",{name:"Посчитать цену и скидку ↓"}).click();
  await expect(page.getByRole("link",{name:"Продолжить · Цена и расходы"})).toBeVisible();
  await reopened.close();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("link", {name:"Подвести итог ↓"}).click();
  await expect(page.getByRole("heading", {name:"Перед настоящим заказом"})).toBeInViewport();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button",{name:"Очистить учебные данные"}).click();
  await expect(page.getByLabel("На чём посчитать цену?")).toHaveValue("sample");
  await expect(page.getByLabel("Мама подарила 1 000 ₽")).not.toBeChecked();
  const damaged = await context.newPage();
  await damaged.goto(app + "/seller/school/pervyi-zakaz");
  await damaged.evaluate(() => localStorage.setItem("lakomio.first-order.v1.public.receipt","{broken"));
  await damaged.reload();
  await expect(damaged.getByText("Не удалось восстановить черновик. Показаны начальные данные.")).toBeVisible();
  await damaged.close();
  const restricted = await browser.newContext({viewport:{width:375,height:812}});
  await restricted.addInitScript(() => Object.defineProperty(window,"localStorage",{get(){throw new DOMException("Denied","SecurityError")}}));
  const unsaved = await restricted.newPage();
  await unsaved.goto(app + "/seller/school/pervyi-zakaz");
  await unsaved.getByLabel("Мама подарила 1 000 ₽").check();
  await expect(unsaved.getByText("0 ₽ по НПД")).toBeVisible();
  await expect(unsaved.getByText("Браузер запретил сохранение. Данные доступны до закрытия страницы.").first()).toBeVisible();
  await restricted.close();
  assert.deepEqual(browserErrors, [], "browser errors: " + browserErrors.join("; "));
  console.log("site browser passed");
} finally {
  await browser?.close();
  child.kill();
  api.close();
}
