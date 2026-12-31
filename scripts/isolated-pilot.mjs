// The pilot only runs with the disposable Supabase service on this runner.
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import assert from "node:assert/strict";
const api = "http://127.0.0.1:54321",
  app = "http://127.0.0.1:3000";
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, api);
assert.equal(process.env.NEXT_PUBLIC_APP_URL, app);
assert.equal(process.env.LAKOMIO_CI_LOCATION, "timeweb-ru");
assert.equal(process.env.LAKOMIO_TEST_ONLY, "1");
assert.equal(process.env.LAKOMIO_NETWORK_ISOLATED, "1");
assert.equal(process.env.GITHUB_ACTIONS, undefined);
assert.equal(process.env.VERCEL, undefined);
assert.equal(process.env.UPSTASH_REDIS_REST_URL, "http://127.0.0.1:8079");
const replica = "http://127.0.0.1:3001";
const unexpected = new Set();
const checkBrowser = () =>
  assert.equal(unexpected.size, 0, "Unexpected browser connection or script error");
const server = createClient(api, process.env.SUPABASE_SERVICE_ROLE_KEY);
const guest = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const browser = await chromium.launch({ channel: "chrome" });
let current;
async function session() {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if ([app, replica].includes(url.origin)) return route.continue();
    unexpected.add(url.origin);
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", () => unexpected.add("pageerror"));
  page.setDefaultTimeout(12000);
  return page;
}
const open = async (p, path, base = app) => {
  current = p;
  await p.goto(base + path, { waitUntil: "networkidle" });
  checkBrowser();
};
const input = (p, name) => p.locator('[name="' + name + '"]');
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const see = (p, text) => p.getByText(text, { exact: false }).first().waitFor();
const cabinet = "/seller/cabinet";
const items = cabinet + "?tab=items";
const shop = "/catalog/pilot-one";
const status = async (p, path) => (await p.request.get(app + path)).status();
async function login(p, suffix, dest, base = app) {
  if (dest === shop) {
    await open(p, shop, base);
    await p.getByRole("link", { name: "Войти для отправки запроса" }).click();
  } else await open(p, "/login?to=" + encodeURIComponent(dest), base);
  await input(p, "phone").fill("+7999999999" + suffix);
  await click(p, "Получить код");
  await input(p, "code").fill("123456");
  await click(p, "Войти");
  await p.waitForURL(/\/consent/);
  await p.getByRole("checkbox").nth(0).check();
  await p.getByRole("checkbox").nth(1).check();
  await click(p, "Продолжить");
  await p.waitForURL(base + dest);
  await p.waitForLoadState("networkidle");
  console.log("OK OTP + consent redirect", dest);
}
async function apply(p, slug) {
  await input(p, "display_name").fill("Кондитер " + slug);
  await input(p, "slug").fill(slug);
  await input(p, "city_id").selectOption({ label: "Волгоград" });
  await input(p, "about").fill("Пробная витрина локального стенда");
  await input(p, "tax_status").selectOption("npd");
  await click(p, "Принять условия и отправить заявку");
  await see(p, "Заявка на проверке");
  console.log("OK pending", slug);
}
async function verify(p, slug) {
  await open(p, "/admin");
  const application = p.getByRole("listitem").filter({
    has: p.getByText("/catalog/" + slug, { exact: true }),
  });
  await click(application, "Подтвердить");
  const dialog = p.getByRole("dialog", { name: "Подтвердить", exact: true });
  await dialog.getByLabel("Причина подтверждения").fill("Данные витрины проверены.");
  await click(dialog, "Подтвердить");
  await see(p, "Заявка подтверждена");
  await application.waitFor({ state: "detached" });
  console.log("OK moderation");
}
try {
  const visitor = await session(),
    owner = await session(),
    second = await session(),
    mod = await session(),
    buyer = await session();
  for (const host of [app, replica]) {
    const health = await visitor.request.get(host + "/api/health", { maxRedirects: 0 });
    assert.equal(health.status(), 200);
    assert.equal((await health.json()).status, "ok");
    assert.match(health.headers()["content-security-policy"], /connect-src 'self';/);
    assert.equal(
      health.headers()["permissions-policy"],
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()"
    );
  }
  const clean = await server.auth.admin.listUsers();
  assert.ok(!clean.error && clean.data.users.length === 0, "Fresh test database required");
  await open(visitor, "/admin");
  assert.equal(new URL(visitor.url()).pathname, "/login");
  const { createServerClient } = await import("@supabase/ssr");
  const { randomUUID } = await import("node:crypto");
  const credentials = { email: "moderator@pilot.example", password: randomUUID() };
  const seeded = await server.auth.admin.createUser({ ...credentials, email_confirm: true });
  assert.equal(seeded.error, null);
  const auth = createServerClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => [],
      setAll: async (rows) =>
        mod.context().addCookies(rows.map(({ name, value }) => ({ name, value, url: app }))),
    },
  });
  assert.equal((await auth.auth.signInWithPassword(credentials)).error, null);
  const { data: accounts, error } = await server.auth.admin.listUsers();
  assert.ok(!error && accounts.users.length === 1);
  const id = accounts.users[0].id;
  const removeRoles = await server.from("user_roles").delete().eq("user_id", id).select("role");
  assert.deepEqual(removeRoles.data, [{ role: "buyer" }]);
  await open(mod, "/admin");
  await mod.getByRole("heading", { name: "Страница не найдена", exact: true }).waitFor();
  const grant = await server.from("user_roles").insert({ user_id: id, role: "moderator" });
  assert.equal(grant.error, null);
  await login(owner, 8, cabinet);
  await apply(owner, "pilot-one");
  await open(visitor, shop);
  assert.equal(await visitor.getByRole("heading", { name: "Кондитер pilot-one" }).count(), 0);
  await verify(mod, "pilot-one");
  await open(visitor, shop);
  await see(visitor, "Кондитер pilot-one");
  const restricted = await guest.from("sellers").select("moderator_comment");
  assert.ok(restricted.error);
  await login(second, 7, cabinet);
  await apply(second, "pilot-two");
  await verify(mod, "pilot-two");
  // Last request before the shared IP limit is exhausted: it must succeed on
  // the replica, otherwise a replica with broken Redis would look "limited".
  await login(buyer, 6, shop, replica);
  await open(buyer, "/admin");
  assert.equal(await buyer.getByText("Заявки кондитеров").count(), 0);
  assert.equal(await status(buyer, "/seller/cabinet/customers"), 403);
  console.log("OK access checks");
  await open(owner, items);
  if (!(await input(owner, "title").first().isVisible()))
    await owner.getByText("＋ Добавить изделие", { exact: true }).click();
  await input(owner, "title").first().fill("Торт Малина");
  await owner
    .getByLabel("Описание", { exact: true })
    .first()
    .fill("Десерт с малиной для праздничного стола");
  await input(owner, "price").first().fill("1400,50");
  await click(owner, "Создать черновик");
  await owner.getByRole("heading", { name: "Торт Малина", exact: true }).waitFor();
  const png = await sharp({
    create: { width: 640, height: 480, channels: 3, background: "#9c455d" },
  })
    .png()
    .toBuffer();
  await owner
    .locator("input[type=file]")
    .setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: png });
  await click(owner, "Загрузить фото");
  await owner.locator("button[value=publish]:enabled").waitFor();
  const { data: photo } = await server
    .from("product_photos")
    .select("id,product_id,storage_path")
    .single();
  assert.ok(photo);
  const img = "/api/photos/" + photo.id;
  assert.equal(await status(visitor, img), 404);
  assert.equal(await status(second, img), 404);
  assert.equal(await status(owner, img), 200);
  console.log("OK draft storage owner only");
  await open(owner, items + "&recipe=" + photo.product_id);
  await owner.getByLabel("Способ приготовления").fill("Приватная запись");
  await owner.getByLabel("Состав", { exact: true }).fill("Сливки, малина");
  await owner.getByLabel("Дополнительные аллергены через запятую").fill("Молоко");
  await owner.getByRole("checkbox", { name: /Я проверил/ }).check();
  await click(owner, "Сохранить рецептуру");
  await see(owner, "Печать этикетки");
  await open(owner, items);
  await owner.locator("button[value=publish]").click();
  await owner.locator("button[value=restore]").waitFor();
  assert.equal(await status(visitor, img), 200);
  await open(visitor, shop);
  await visitor.getByText("Состав и аллергены").click();
  await see(visitor, "Сливки, малина");
  assert.ok(!(await visitor.content()).includes("Приватная запись"));
  console.log("OK product publication, image and label");
  await open(buyer, shop);
  const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  await input(buyer, "brief").fill("Торт Малина на праздник");
  await input(buyer, "eventDate").fill(day);
  await input(buyer, "portions").fill("8");
  await input(buyer, "share").check();
  await click(buyer, "Отправить запрос");
  await see(buyer, "Запрос отправлен");
  await open(second, cabinet);
  assert.equal(await second.getByText("Торт Малина на праздник").count(), 0);
  await open(owner, cabinet);
  await see(owner, "Торт Малина на праздник");
  await click(owner, "Уточнить детали");
  await see(owner, "Уточнение");
  await click(owner, "Записать предложение");
  const quote = owner.getByRole("dialog", { name: "Записать предложение", exact: true });
  await input(quote, "price").fill("1700");
  await input(quote, "note").fill("Самовывоз в полдень");
  await click(quote, "Записать предложение");
  await quote.waitFor({ state: "hidden" });
  await see(owner, "Цена предложена");
  await click(owner, "Подтвердить заказ");
  const confirmation = owner.getByRole("dialog", { name: "Подтвердить заказ", exact: true });
  await input(confirmation, "agreed").check();
  await click(confirmation, "Подтвердить заказ");
  await confirmation.waitFor({ state: "hidden" });
  for (const step of ["Начать работу", "Готов к выдаче", "Отметить выдачу"])
    await click(owner, step);
  await owner.getByText("Выдан", { exact: true }).first().waitFor();
  const order = await server.from("inquiries").select("stage,price_kopecks").single();
  assert.deepEqual(order.data, { stage: "completed", price_kopecks: 170000 });
  console.log("OK inquiry quote confirmation production handover");
  await open(owner, cabinet + "?tab=clients");
  await owner.locator('a[href*="client="]').first().click();
  await input(owner, "preferences").fill("Побольше малины");
  await click(owner, "Сохранить карточку");
  await see(owner, "Сохранено");
  for (const p of [owner, second]) {
    const response = await p.request.get(app + cabinet + "/customers");
    assert.equal(response.status(), 200);
    assert.equal((await response.text()).includes("Побольше малины"), p === owner);
  }
  console.log("OK isolated CRM and CSV");
  await open(owner, items);
  await owner.locator("button[value=restore]").click();
  await owner.locator("button[value=remove]").waitFor();
  assert.equal(await status(visitor, img), 404);
  await owner.locator("button[value=remove]").click();
  await owner.locator("button[value=remove]").waitFor({ state: "detached" });
  assert.equal(await status(owner, img), 404);
  const file = await server.storage.from("product-drafts").download(photo.storage_path);
  assert.ok(file.error);
  console.log("OK unpublish and delete photo");
  current = visitor;
  const ping = await fetch(process.env.UPSTASH_REDIS_REST_URL, {
    method: "POST",
    headers: {
      authorization: "Bearer " + process.env.UPSTASH_REDIS_REST_TOKEN,
      "content-type": "application/json",
    },
    body: JSON.stringify(["PING"]),
    redirect: "error",
  });
  assert.equal((await ping.json()).result, "PONG");
  await visitor.goto(replica + "/login", { waitUntil: "networkidle" });
  await input(visitor, "phone").fill("+79999999999");
  await click(visitor, "Получить код");
  await see(visitor, "Слишком много попыток");
  checkBrowser();
  console.log("OK shared IP limit on second instance after a successful sign-in there");
} catch (e) {
  console.error("Stage", current?.url().split("?")[0]);
  throw e;
} finally {
  await browser.close();
}
