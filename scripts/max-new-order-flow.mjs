import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { expect } from "@playwright/test";

export async function checkMaxNewOrder({
  page,
  context,
  buyerContext,
  otherContext,
  app,
  shot,
  day,
  width,
  rpc,
  scalar,
  sql,
  quote,
  shop,
  owner,
  buyer,
}) {
  const product = randomUUID();
  await sql(
    `insert into public.products(id,seller_id,slug,title,description,price_kopecks,lead_time_hours,status,published_at)
    values(${quote(product)},${quote(shop)},'max-mochi','Моти с манго','Рисовый десерт с манго',25000,0,'published',now())`,
    "root"
  );
  assert.equal(
    await rpc("save_shop_option", {
      p_id: randomUUID(),
      p_product: product,
      p_version: 0,
      p_details: {
        filling: "Манго",
        weight: 80,
        portions: 1,
        unitCount: 1,
        price: 25000,
        composition: "Рис, манго",
        allergens: "",
        nutrition: null,
      },
      p_active: true,
    }),
    "ok"
  );
  assert.equal(
    await rpc("save_cart_fulfillment", {
      p_version: 0,
      p_pickup: true,
      p_pickup_note: "Самовывоз в центре",
      p_delivery: false,
      p_delivery_area: "",
      p_delivery_fee: 0,
      p_carrier: "seller",
    }),
    "ok"
  );
  const errors = [];
  const customer = await buyerContext.newPage();
  const outsider = await otherContext.newPage();
  for (const screen of [page, customer, outsider])
    screen.on("pageerror", (e) => errors.push(e.message));

  const settings = app + "/seller/cabinet?tab=settings#max";
  await page.goto(settings);
  const panel = page.getByRole("region", { name: "Новые заказы в MAX" });
  await panel.getByRole("button", { name: "Подключить MAX" }).tap();
  await panel.getByRole("link", { name: "Открыть тестовый диалог" }).tap();
  await page.getByRole("button", { name: "Связать диалог" }).tap();
  await expect(page.getByText("Вернитесь в настройки", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "В настройки кондитера" }).tap();
  await panel.getByRole("button", { name: "Подтвердить диалог" }).tap();
  await expect(panel.getByText("Оповещения подключены", { exact: false })).toBeVisible();
  await shot("max-connected", page);
  await panel.getByRole("link", { name: "Открыть тестовый диалог" }).tap();
  await expect(page.getByText("Сообщений пока нет.")).toBeVisible();

  await customer.goto(app + "/catalog/manual-anna");
  await customer.getByRole("button", { name: "Моти с манго", exact: true }).tap();
  const basket = customer.getByRole("dialog");
  await basket.getByRole("button", { name: "В корзину", exact: true }).tap();
  await customer.getByRole("button", { name: /^Корзина \(1\)/ }).tap();
  await basket.getByRole("button", { name: "Выбрать дату" }).tap();
  await basket.getByLabel("Дата получения").fill(day);
  await basket.getByRole("button", { name: "Далее — получение" }).tap();
  await basket.getByRole("button", { name: "Проверить заказ" }).tap();
  await basket.getByRole("checkbox").check();
  await basket.getByRole("button", { name: "Отправить кондитеру" }).tap();
  await expect(basket.getByRole("link", { name: "Открыть мой заказ" })).toBeVisible();
  const order = await scalar(
    `(select inquiry_id from public.storefront_orders where seller_id=${quote(shop)})`
  );
  const target = "/seller/cabinet?tab=orders&order=" + order;
  await page.bringToFront();
  const open = page.getByRole("link", { name: "Открыть заказ", exact: true });
  await expect(open).toHaveAttribute("href", target, { timeout: 15000 });
  await expect(open).toHaveCount(1);
  await expect(page.locator("main")).not.toContainText("+7999");
  await shot("max-message", page);
  await open.tap();
  await expect(page).toHaveURL(app + target);
  await expect(page.locator("main")).toContainText("Моти с манго");
  await shot("max-order", page);

  await page.goto(app + "/max-simulator");
  await context.clearCookies({ name: "sb-127-auth-token" });
  // A fresh tab discards cached seller views, while keeping the independent MAX identity.
  const login = await context.newPage();
  login.on("pageerror", (e) => errors.push(e.message));
  await login.goto(app + "/max-simulator");
  await login.getByRole("link", { name: "Открыть заказ", exact: true }).tap();
  await expect(login.getByRole("heading", { name: "Вход по телефону" })).toBeVisible();
  assert.equal(new URL(login.url()).searchParams.get("to"), target);
  await expect(login.locator('input[name="to"]')).toHaveValue(target);
  await shot("max-login", login);
  if (width === 320)
    await sql(
      `delete from public.user_consents where user_id=${quote(owner)} and consent_type='terms'`,
      "root"
    );
  await login.getByLabel("Номер телефона").fill("+79990000001");
  await login.getByRole("button", { name: "Получить код" }).tap();
  await login.getByLabel("Код из SMS").fill("246810");
  await login.getByRole("button", { name: "Войти", exact: true }).tap();
  if (width === 320) {
    await expect(login.getByRole("heading", { name: "Нужно ваше согласие" })).toBeVisible();
    await expect(login.locator('input[name="to"]')).toHaveValue(target);
    for (const field of await login.getByRole("checkbox").all()) await field.check();
    await login.getByRole("button", { name: "Продолжить" }).tap();
  }
  await expect(login).toHaveURL(app + target);
  await expect(login.locator("main")).toContainText("Моти с манго");
  await shot("max-after-login", login);
  await outsider.goto(app + "/max-simulator");
  await expect(outsider.getByRole("link", { name: "Открыть заказ", exact: true })).toHaveCount(0);
  await outsider.goto(app + target);
  await expect(outsider.getByRole("heading", { name: "Страница не найдена" })).toBeVisible();
  await expect(outsider.locator("main")).not.toContainText("Моти с манго");
  await login.goto(settings);
  await login.getByRole("button", { name: "Отключить оповещения" }).tap();
  await expect(login.getByRole("button", { name: "Подключить MAX" })).toBeVisible();
  assert.equal(
    await rpc(
      "submit_inquiry",
      {
        p_slug: "manual-anna",
        p_user: buyer,
        p_token: randomUUID(),
        p_phone: "+79990000003",
        p_date: day,
        p_portions: 1,
        p_budget: null,
        p_brief: "После отключения",
      },
      "service"
    ),
    true
  );
  await page.goto(app + "/max-simulator");
  await expect(page.getByText("Сообщений пока нет.")).toBeVisible();
  assert.equal(await scalar("(select count(*) from private.max_sim_messages)"), 0);
  assert.deepEqual(errors, []);
  console.log(
    `MAX ${width}px: connection, storefront cart, automatic notice, exact order, OTP, isolation and disconnect passed`
  );
}

// A build with a loopback public URL must still hide the simulator if pointed at another database.
export async function checkMaxRuntimeGate() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const remote = "https://unused.invalid";
  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "production",
        LAKOMIO_MAX_SIMULATION: "1",
        NEXT_PUBLIC_SUPABASE_URL: remote,
        LAKOMIO_RU_SUPABASE_ORIGIN: remote,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-demo",
        SUPABASE_SERVICE_ROLE_KEY: "test-only",
      },
      stdio: "inherit",
    }
  );
  const closed = once(child, "close");
  try {
    let response;
    for (let attempt = 0; attempt < 60 && !response; attempt++) {
      assert.equal(child.exitCode, null);
      response = await fetch(`http://127.0.0.1:${port}/max-simulator`).catch(() => null);
      if (!response) await delay(200);
    }
    assert.ok(response, "local app did not start");
    const html = await response.text();
    assert.match(html, /Страница не найдена/);
    assert.ok(!html.includes("Сообщений пока нет."));
    console.log("MAX simulator hidden when the runtime database differs from the local build");
  } finally {
    child.kill("SIGTERM");
    await closed;
  }
}
