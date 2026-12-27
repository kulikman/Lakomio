import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

// Real disposable PostgreSQL/RLS; only Auth and the HTTP PostgREST transport are fixtures.
assert.equal(process.env.LAKOMIO_TEST_ONLY, "1");
assert.equal(process.env.PGHOST, "127.0.0.1");
assert.equal(process.env.PGDATABASE, "lakomio_test");
assert.equal(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321",
  "http://127.0.0.1:54321"
);
const exec = promisify(execFile);
const quote = (value) => (value == null ? "null" : "'" + String(value).replaceAll("'", "''") + "'");
const ids = Array.from(
  { length: 4 },
  (_, n) => `40000000-0000-4000-8000-${String(n + 1).padStart(12, "0")}`
);
const [owner, other, buyer, admin] = ids;
const shop = "40000000-0000-4000-8001-000000000001";
const secondShop = "40000000-0000-4000-8001-000000000002";
const identities = {
  "owner-test": owner,
  "other-test": other,
  "buyer-test": buyer,
  "admin-test": admin,
};
const sql = async (statement, actor) => {
  const role = actor === "service" ? "service_role" : actor ? "authenticated" : "anon";
  const context =
    actor === "root"
      ? ""
      : `set local role ${role}; set local "request.jwt.claim.sub"=${quote(actor === "service" ? "" : (actor ?? ""))};`;
  const { stdout } = await exec(
    "psql",
    ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", `begin; ${context} ${statement}; commit;`],
    { timeout: 15000 }
  );
  return stdout.trim();
};
const scalar = async (expression, actor = "root") =>
  JSON.parse(await sql(`select coalesce(to_jsonb(${expression}),'null'::jsonb)`, actor));
const rows = async (query, actor) =>
  JSON.parse(await sql(`select coalesce(jsonb_agg(t),'[]'::jsonb) from (${query}) t`, actor));
const rpc = (name, args, actor = owner) =>
  scalar(
    `public.${name}(${Object.entries(args)
      .map(([key, value]) => `${key}=>${quote(value)}`)
      .join(",")})`,
    actor
  );
const day = await scalar("current_date+3");
const clean = async () => {
  await sql(
    `delete from public.audit_logs where user_id in (${ids.map(quote).join(",")});
   delete from public.sellers where id in (${quote(shop)},${quote(secondShop)});
   delete from auth.users where id in (${ids.map(quote).join(",")})`,
    "root"
  );
};
const seed = async () => {
  await clean();
  await sql(
    `insert into auth.users(id,phone) values ${ids.map((id, n) => `(${quote(id)},'+7999000000${n + 1}')`).join(",")};
   insert into public.user_roles(user_id,role) values (${quote(owner)},'seller'),(${quote(other)},'seller'),(${quote(admin)},'admin');
   insert into public.user_consents(user_id,consent_type,document_version)
    select id,t,'2026-12-13' from auth.users cross join unnest(array['terms','personal_data']) t where id in (${ids.map(quote).join(",")});
   insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
    select ${quote(shop)},${quote(owner)},'manual-anna',id,'Мастер Анна','verified',now() from public.cities where name='Волгоград';
   insert into public.sellers(id,profile_id,slug,city_id,display_name,status,verified_at)
    select ${quote(secondShop)},${quote(other)},'manual-other',id,'Другой мастер','verified',now() from public.cities where name='Волгоград';`,
    "root"
  );
  await rpc("set_day_limit", { p_day: day, p_slots: 1 });
  assert.equal(
    await scalar(
      `public.submit_inquiry('manual-anna',${quote(buyer)},gen_random_uuid(),'+79990000003',${quote(day)},8,null,'Запрос с витрины')`
    ),
    true
  );
};

const functions = new Set([
  "my_application",
  "my_customers",
  "workshop_month",
  "my_inquiries",
  "my_inquiry_events",
  "admin_inquiry",
]);
const commands = new Set([
  "save_external_customer",
  "create_manual_order",
  "move_order",
  "set_day_limit",
  "admin_reveal_inquiry_phone",
]);
const tables = new Set([
  "user_roles",
  "user_consents",
  "cities",
  "sellers",
  "profiles",
  "inquiries",
  "order_events",
  "seller_tax_guides",
  "notifications",
  "audit_logs",
]);
const filteredQuery = (base, search) => {
  const conditions = [];
  for (const [key, value] of search) {
    if (["select", "order", "offset", "limit"].includes(key)) continue;
    if (key === "or") {
      const match =
        /^\(customer_id\.gt\.([a-f0-9-]+),and\(customer_id\.eq\.([a-f0-9-]+),customer_kind\.gt\.(account|external)\)\)$/.exec(
          value
        );
      assert.ok(match, "unexpected cursor");
      conditions.push(
        `(customer_id>${quote(match[1])} or (customer_id=${quote(match[2])} and customer_kind>${quote(match[3])}))`
      );
      continue;
    }
    assert.match(key, /^[a-z_]+$/);
    if (value === "not.is.null") conditions.push(`${key} is not null`);
    else if (value === "is.null") conditions.push(`${key} is null`);
    else if (value.startsWith("eq.")) conditions.push(`${key}=${quote(value.slice(3))}`);
    else if (value.startsWith("gt.")) conditions.push(`${key}>${quote(value.slice(3))}`);
    else if (value.startsWith("in.("))
      conditions.push(
        `${key} in (${value
          .slice(4, -1)
          .split(",")
          .map((item) => quote(item.replaceAll('"', "")))
          .join(",")})`
      );
    else throw new Error("unsupported fixture filter " + value);
  }
  let query = `select * from (${base}) q${conditions.length ? " where " + conditions.join(" and ") : ""}`;
  if (search.has("order")) {
    const order = search.get("order");
    assert.match(order, /^[a-z_]+\.(?:asc|desc)(?:,[a-z_]+\.(?:asc|desc))*$/);
    query += " order by " + order.replaceAll(".", " ");
  }
  for (const key of ["limit", "offset"])
    if (search.has(key)) {
      assert.match(search.get(key), /^\d+$/);
      query += ` ${key} ${search.get(key)}`;
    }
  return query;
};
let loseCreateResponse = false;
const fixtureErrors = [];
const api = createServer(async (req, res) => {
  const send = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    const token = req.headers.authorization?.replace("Bearer ", "");
    const actor = token === "test-only" ? "service" : identities[token];
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const args = raw ? JSON.parse(raw) : {};
    if (path === "/auth/v1/user")
      return actor && actor !== "service"
        ? send({
            id: actor,
            aud: "authenticated",
            role: "authenticated",
            phone: "+7999000000" + (ids.indexOf(actor) + 1),
            phone_confirmed_at: "2026-12-20T08:00:00Z",
          })
        : send({ message: "no session" }, 401);
    const name = path.split("/").at(-1);
    if (path.startsWith("/rest/v1/rpc/") && commands.has(name)) {
      for (const key of Object.keys(args)) assert.match(key, /^p_[a-z_]+$/);
      const result = await rpc(name, args, actor);
      if (name === "create_manual_order" && result && loseCreateResponse) {
        loseCreateResponse = false;
        return send({ message: "simulated response lost after commit" }, 400);
      }
      return send(result);
    }
    let base;
    if (path.startsWith("/rest/v1/rpc/") && functions.has(name)) {
      for (const key of Object.keys(args)) assert.match(key, /^p_[a-z_]+$/);
      base = `select * from public.${name}(${Object.entries(args)
        .map(([key, value]) => `${key}=>${quote(value)}`)
        .join(",")})`;
    } else if (path.startsWith("/rest/v1/") && tables.has(name)) {
      if (name === "audit_logs" && req.method === "POST") {
        await sql(
          `insert into public.audit_logs(user_id,action,resource,metadata) values(${quote(args.user_id)},${quote(args.action)},${quote(args.resource)},${quote(JSON.stringify(args.metadata ?? {}))}::jsonb)`,
          actor
        );
        return send([]);
      }
      if (name === "sellers")
        base = "select id,slug,city_id,display_name,about,status from public.sellers";
      else if (name === "inquiries")
        base = `select i.*,case when c.id is null then null else jsonb_build_object('id',c.id,'name',c.name,'phone',c.phone,'contact',c.contact) end as external_customers
        from public.inquiries i left join public.external_customers c on c.id=i.external_customer_id and c.seller_id=i.seller_id`;
      else base = `select * from public.${name}`;
    } else return send({ message: "unexpected " + path }, 404);
    const data = await rows(filteredQuery(base, url.searchParams), actor);
    if (req.method === "HEAD") {
      res.setHeader("Content-Range", "0-0/" + data.length);
      return send(null);
    }
    return send(req.headers.accept?.includes("vnd.pgrst.object") ? (data[0] ?? null) : data);
  } catch (error) {
    fixtureErrors.push(req.url);
    console.error("fixture request failed", req.url, error.stderr ?? error.message);
    return send({ message: "fixture query failed" }, 400);
  }
});
const listener = createServer();
await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const app = `http://127.0.0.1:${port}`;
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
  for (let i = 0; i < 80; i++) {
    assert.equal(child.exitCode, null);
    try {
      await fetch(app + "/api/health");
      break;
    } catch {
      await delay(200);
    }
  }
  browser = await chromium.launch({ channel: "chrome" });
  for (const width of [375, 320]) {
    await seed();
    const contexts = await Promise.all(
      Object.entries(identities).map(async ([token, id]) => {
        const context = await browser.newContext({
          viewport: { width, height: 812 },
          isMobile: true,
          hasTouch: true,
        });
        const auth = {
          user: { id, aud: "authenticated", role: "authenticated" },
          access_token: token,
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
    const [context, otherContext, buyerContext, adminContext] = contexts;
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const shot = async (name) => {
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        "horizontal overflow"
      );
      if (process.env.LAKOMIO_QA_OUTPUT) {
        await mkdir(process.env.LAKOMIO_QA_OUTPUT, { recursive: true });
        await page.screenshot({
          path: `${process.env.LAKOMIO_QA_OUTPUT}/${width}-${name}.png`,
          fullPage: true,
        });
      }
    };
    const card = (brief) =>
      page.getByRole("article").filter({ has: page.getByText(brief, { exact: true }) });
    const move = async (brief, title, fill) => {
      await card(brief).getByRole("button", { name: title, exact: true }).tap();
      const dialog = page.getByRole("dialog", { name: title });
      await expect(dialog).toBeVisible();
      if (fill) await fill(dialog);
      await dialog.getByRole("button", { name: title, exact: true }).tap();
      return dialog;
    };
    const brief = `Медовик ${width}, 2 кг`;
    await page.goto(app + "/seller/cabinet?tab=orders");
    await page.getByText("Добавить ручной заказ", { exact: true }).tap();
    await page.getByLabel("Имя клиента", { exact: true }).fill(`Мария ${width}`);
    await page.getByText("Другой контакт и заметка", { exact: true }).tap();
    await page.getByLabel("Другой контакт", { exact: true }).fill("@maria");
    await page.getByLabel("Откуда заказ").selectOption("telegram");
    await page.getByLabel("Что приготовить и условия").fill(brief);
    await page.getByLabel("Дата выдачи", { exact: true }).fill(day);
    await page.getByLabel("Время выдачи (необязательно)").fill("15:30");
    await page.getByLabel("Цена, ₽ (или уточнить)").fill("4800,50");
    loseCreateResponse = true;
    await page.getByRole("button", { name: "Записать заказ", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "Ответ не получен" })).toBeVisible();
    assert.equal(
      await scalar(
        `(select count(*) from public.inquiries where seller_id=${quote(shop)} and customer_id is null)`
      ),
      1
    );
    await expect(page.getByLabel("Что приготовить и условия")).toHaveValue(brief);
    await page.getByRole("button", { name: "Записать заказ", exact: true }).tap();
    await expect(card(brief)).toBeVisible();
    await expect(card(brief).getByText("Цена записана", { exact: true }).first()).toBeVisible();
    await expect(card(brief).getByText("Контакт: @maria", { exact: true })).toBeVisible();
    await expect(card(brief).getByRole("link", { name: /Позвонить/ })).toHaveCount(0);
    assert.equal(
      await scalar(
        `(select count(*) from public.inquiries where seller_id=${quote(shop)} and customer_id is null)`
      ),
      1
    );
    assert.equal(
      await scalar(
        `(select count(*) from public.external_customers where seller_id=${quote(shop)})`
      ),
      1
    );
    await shot("created");
    await move(brief, "Подтвердить заказ", (dialog) => dialog.getByRole("checkbox").check());
    await expect(card(brief).getByRole("button", { name: "Начать работу" })).toBeVisible();
    await move("Запрос с витрины", "Записать предложение", async (dialog) => {
      await dialog.getByLabel("Цена, ₽").fill("2500");
      await dialog.getByLabel("Условия предложения").fill("Самовывоз");
    });
    const full = await move("Запрос с витрины", "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(full.getByRole("alert")).toContainText("Все места заняты");
    await full.getByRole("button", { name: "Закрыть", exact: true }).tap();
    await page.goto(app + `/seller/cabinet?tab=calendar&month=${day.slice(0, 7)}&day=${day}`);
    await expect(page.getByRole("heading", { name: /занято 1 · запросов 1/ })).toBeVisible();
    await shot("calendar-full");
    const cancel = await move(brief, "Отменить заказ", (dialog) =>
      dialog.getByLabel("Причина").fill("Клиент перенёс заказ")
    );
    await expect(cancel).toBeHidden();
    await expect(page.getByRole("heading", { name: /занято 0 · запросов 1/ })).toBeVisible();
    await card(brief).getByRole("link", { name: "Карточка клиента" }).tap();
    await expect(page.getByRole("heading", { name: `Мария ${width}`, exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Добавить заказ этому клиенту" }).tap();
    const second = `Повторный медовик ${width}`;
    await page.getByLabel("Откуда заказ").selectOption("phone");
    await page.getByLabel("Что приготовить и условия").fill(second);
    await page.getByLabel("Дата выдачи", { exact: true }).fill(day);
    await page.getByLabel("Цена, ₽ (или уточнить)").fill("4200");
    await page.getByRole("button", { name: "Записать заказ", exact: true }).tap();
    await expect(card(second)).toBeVisible();
    assert.equal(
      await scalar(
        `(select count(*) from public.external_customers where seller_id=${quote(shop)})`
      ),
      1
    );
    await move(second, "Подтвердить заказ", (dialog) => dialog.getByRole("checkbox").check());
    for (const action of ["Начать работу", "Готов к выдаче", "Отметить выдачу"]) {
      await card(second).getByRole("button", { name: action, exact: true }).tap();
      if (action !== "Отметить выдачу")
        await expect(
          card(second).getByRole("button", {
            name: action === "Начать работу" ? "Готов к выдаче" : "Отметить выдачу",
            exact: true,
          })
        ).toBeVisible();
    }
    await expect(card(second).getByText("Выдан", { exact: true }).first()).toBeVisible();
    await shot("completed");
    const manualId = await scalar(`(select id from public.inquiries where brief=${quote(second)})`);
    const contactId = await scalar(
      `(select external_customer_id from public.inquiries where id=${quote(manualId)})`
    );
    await card(second).getByRole("link", { name: "Карточка клиента" }).tap();
    await expect(page.getByRole("heading", { name: `Мария ${width}`, exact: true })).toBeVisible();
    const version = await scalar(
      `(select version from public.external_customers where id=${quote(contactId)})`
    );
    await expect(page.locator('input[name="version"]')).toHaveValue(String(version));
    await rpc("save_external_customer", {
      p_id: contactId,
      p_token: null,
      p_name: `Мария ${width}`,
      p_phone: null,
      p_contact: "@changed",
      p_preferences: "",
      p_version: version,
    });
    await page.getByLabel("Телефон (необязательно)").fill("+7 (999) 000-00-05");
    await page.getByRole("button", { name: "Сохранить клиента", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "Карточка изменилась" })).toBeVisible();
    assert.equal(
      await scalar(`(select contact from public.external_customers where id=${quote(contactId)})`),
      "@changed"
    );
    await page.reload();
    await page.getByLabel("Телефон (необязательно)").fill("+7 (999) 000-00-05");
    await page.getByRole("button", { name: "Сохранить клиента", exact: true }).tap();
    await expect(page.getByRole("status").filter({ hasText: "Сохранено" })).toBeVisible();
    assert.equal(
      await scalar(`(select phone from public.external_customers where id=${quote(contactId)})`),
      "+79990000005"
    );
    await page.getByRole("link", { name: "← Все клиенты", exact: true }).tap();
    await page.locator("summary").filter({ hasText: "Добавить клиента" }).tap();
    const newName = `Лена ${width}`;
    await page.getByLabel("Имя клиента", { exact: true }).fill(newName);
    await page.getByRole("button", { name: "Добавить клиента", exact: true }).tap();
    const newCard = page
      .getByRole("link")
      .filter({ has: page.getByRole("heading", { name: newName, exact: true }) });
    await expect(newCard).toBeVisible();
    await expect(newCard).toContainText("Добавлен");
    await expect(newCard).toContainText("Заказов — 0");
    await newCard.tap();
    await page.getByRole("link", { name: "Добавить заказ этому клиенту" }).tap();
    await page.getByLabel("Откуда заказ").selectOption("in_person");
    await page.getByLabel("Что приготовить и условия").fill(`Цена уточняется ${width}`);
    await page.getByLabel("Дата выдачи", { exact: true }).fill(day);
    await page.getByRole("button", { name: "Записать заказ", exact: true }).tap();
    await expect(
      card(`Цена уточняется ${width}`).getByText("Не подтверждён", { exact: true })
    ).toBeVisible();
    await expect(
      card(`Цена уточняется ${width}`).getByRole("button", {
        name: "Подтвердить заказ",
        exact: true,
      })
    ).toHaveCount(0);
    assert.equal(
      await scalar(
        `(select count(*) from public.external_customers where seller_id=${quote(shop)})`
      ),
      2
    );
    await shot("unpriced-order");
    const csv = await context.request.get(app + "/seller/cabinet/customers");
    assert.equal(csv.status(), 200);
    assert.match(await csv.text(), new RegExp(`Мария ${width}`));
    for (const [ctx, path] of [
      [otherContext, `/seller/cabinet?tab=clients&kind=external&client=${contactId}`],
      [buyerContext, `/account/requests/${manualId}`],
      [adminContext, `/admin/inquiries/${manualId}`],
    ]) {
      const response = await ctx.request.get(app + path);
      const text = await response.text();
      assert.ok(response.status() === 404 || text.includes("Страница не найдена"));
      assert.ok(!text.includes(second));
      assert.ok(!text.includes("@maria"));
      assert.ok(!text.includes("@changed"));
    }
    const adminList = await adminContext.request.get(app + "/admin/inquiries");
    assert.equal(adminList.status(), 200);
    assert.ok(!(await adminList.text()).includes(manualId));
    assert.equal(
      await scalar(`(select count(*) from auth.users where id in (${ids.map(quote).join(",")}))`),
      4
    );
    assert.deepEqual(errors, []);
    await Promise.all(contexts.map((ctx) => ctx.close()));
    console.log(
      `Manual create/retry, shared capacity, cancellation, repeat, handover and private access passed at ${width}px`
    );
  }
  // Two real database connections compete for a single slot with different sources.
  const future = await scalar("current_date+5");
  const token = randomUUID();
  const params = {
    p_token: token,
    p_customer: null,
    p_name: "Конкуренция",
    p_phone: null,
    p_contact: null,
    p_preferences: "",
    p_source: "phone",
    p_date: future,
    p_time: null,
    p_portions: null,
    p_brief: "Ручной конкурентный заказ",
    p_price: 100000,
  };
  const created = await Promise.all([
    rpc("create_manual_order", params),
    rpc("create_manual_order", params),
  ]);
  assert.equal(created[0], created[1]);
  await scalar(
    `public.submit_inquiry('manual-anna',${quote(buyer)},gen_random_uuid(),'+79990000003',${quote(future)},8,null,'Конкурент с витрины')`
  );
  const publicId = await scalar(
    `(select id from public.inquiries where brief='Конкурент с витрины')`
  );
  await rpc("move_order", {
    p_id: publicId,
    p_from: "request_submitted",
    p_to: "quoted",
    p_price: 100000,
    p_note: "Самовывоз",
  });
  await rpc("set_day_limit", { p_day: future, p_slots: 1 });
  const confirm = (id) =>
    rpc("move_order", {
      p_id: id,
      p_from: "quoted",
      p_to: "confirmed",
      p_price: null,
      p_note: "Согласовано",
    });
  assert.deepEqual((await Promise.all([confirm(created[0]), confirm(publicId)])).sort(), [
    "full",
    "ok",
  ]);
  assert.equal(
    await scalar(
      `(select used from public.workshop_month(${quote(future)}) where day=${quote(future)})`,
      owner
    ),
    1
  );
  console.log("Concurrent manual retries and mixed-source confirmations passed");
  assert.deepEqual(fixtureErrors, [], "fixture query failures");
} finally {
  await browser?.close();
  child.kill("SIGTERM");
  api.closeAllConnections();
  await new Promise((resolve) => api.close(resolve));
  await clean();
}
