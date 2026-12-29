import { checkMaxNewOrder, checkMaxRuntimeGate } from "./max-new-order-flow.mjs";
import { checkStorefrontCart } from "./storefront-cart-flow.mjs";
import { checkStorefrontShop } from "./storefront-shop-flow.mjs";
import { checkCustomerSearch } from "./customer-search-flow.mjs";
import { checkSellerLaunch } from "./seller-launch-flow.mjs";
import { checkShoppingList } from "./shopping-list-flow.mjs";
import { checkOrderMaterials } from "./order-materials-flow.mjs";
import { checkPurchases } from "./purchase-flow.mjs";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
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
const quote = (value) =>
  value == null
    ? "null"
    : "'" +
      String(
        Array.isArray(value)
          ? "{" + value.join(",") + "}"
          : typeof value === "object"
            ? JSON.stringify(value)
            : value
      ).replaceAll("'", "''") +
      "'";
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
      .map(([key, value]) => `${key}=>${quote(["p_lines", "p_items"].includes(key) ? JSON.stringify(value) : value)}`)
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
  loseShopResponse = true;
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

const maxOnly = process.env.LAKOMIO_MAX_ONLY === "1";
const functions = new Set([
  "max_sim_messages",
  "catalog_shop_options",
  "my_shop_options",
  "order_material_needs",
  "purchase_receipts",
  "purchase_stock",
  "my_items",
  "my_photos",
  "costing_recipes",
  "my_application",
  "my_customers",
  "workshop_month",
  "my_inquiries",
  "my_inquiry_events",
  "admin_inquiry",
]);
const commands = new Set([
  "claim_max_sim_dialog", "seller_max_simulation",
  "save_cart_fulfillment", "submit_shop_cart",
  "save_shop_option", "save_shop_fulfillment", "submit_shop_order", "start_shop_review", "publish_shop_review", "attach_review_media", "review_media_access", "own_review_media", "remove_shop_review_media", "public_shop_reviews", "admin_shop_reviews", "admin_moderate_review",
  "save_customer",
  "submit_inquiry",
  "save_item",
  "change_item",
  "attach_photo",
  "update_seller_profile",
  "shopping_plan",
  "save_recipe",
  "record_purchase",
  "count_material",
  "use_order_materials",
  "save_order_calculation",
  "my_recipe",
  "save_external_customer",
  "create_manual_order",
  "move_order",
  "set_day_limit",
  "set_day_override",
  "create_workshop_task",
  "change_workshop_task",
  "save_workshop_calendar",
  "add_workshop_vacation",
  "cancel_workshop_vacation",
  "booking_day",
  "reschedule_day",
  "reschedule_order",
  "repeat_order",
  "admin_reveal_inquiry_phone",
]);
const tables = new Set([
  "shop_options", "shop_fulfillment", "storefront_orders", "shop_reviews",
  "products",
  "product_photos",
  "product_labels",
  "purchase_revisions",
  "material_movements",
  "user_roles",
  "user_consents",
  "cities",
  "sellers",
  "profiles",
  "inquiries",
  "order_events",
  "order_calculations",
  "workshop_tasks",
  "workshop_calendar",
  "workshop_vacations",
  "seller_tax_guides",
  "notifications",
  "audit_logs",
]);
const filteredQuery = (base, search) => {
  const conditions = [];
  for (const [key, value] of search) {
    if (["select", "order", "offset", "limit"].includes(key)) continue;
    if (
      key === "or" &&
      /^\(customer_id\.eq\.[a-f0-9-]+,repeat_customer_id\.eq\.[a-f0-9-]+\)$/.test(value)
    ) {
      const [a, b] = value
        .slice(1, -1)
        .split(",")
        .map((part) => part.split(".").at(-1));
      conditions.push(`(customer_id=${quote(a)} or repeat_customer_id=${quote(b)})`);
      continue;
    }
    if (key === "or" && value.startsWith("(name.imatch.")) {
      const match =
        /^\(name\.imatch\.("(?:[^"\\]|\\.)*"),contact\.imatch\.("(?:[^"\\]|\\.)*")(?:,phone\.imatch\.("(?:[^"\\]|\\.)*"))?\)$/.exec(
          value
        );
      assert.ok(match, "unexpected customer search");
      const terms = ["name", "contact", "phone"].flatMap((column, i) =>
        match[i + 1] ? [column + " ~* " + quote(JSON.parse(match[i + 1]))] : []
      );
      conditions.push("(" + terms.join(" or ") + ")");
      continue;
    }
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
    else if (value.startsWith("gte.")) conditions.push(`${key}>=${quote(value.slice(4))}`);
    else if (value.startsWith("lte.")) conditions.push(`${key}<=${quote(value.slice(4))}`);
    else if (value.startsWith("lt.")) conditions.push(`${key}<${quote(value.slice(3))}`);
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
    assert.match(
      order,
      /^[a-z_]+\.(?:asc|desc)(?:\.nulls(?:first|last))?(?:,[a-z_]+\.(?:asc|desc)(?:\.nulls(?:first|last))?)*$/
    );
    query +=
      " order by " +
      order
        .split(",")
        .map((item) => {
          const [column, direction, nulls] = item.split(".");
          return `${column} ${direction}${nulls ? " nulls " + nulls.slice(5) : ""}`;
        })
        .join(",");
  }
  for (const key of ["limit", "offset"])
    if (search.has(key)) {
      assert.match(search.get(key), /^\d+$/);
      query += ` ${key} ${search.get(key)}`;
    }
  return query;
};
let loseShopResponse = false;
let losePurchaseResponse = false;
let loseStockReply;
let loseCreateResponse = false;
let loseTaskResponse = false;
let loseRepeatResponse = false;
let loseRescheduleResponse = false;
let loseCalculationResponse = false;
const fixtureErrors = [];
const photoObjects = new Map();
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
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    if (/^\/storage\/v1\/object\/(product-drafts|review-media)\//.test(path) && actor === "service") {
      const storagePath = path.slice("/storage/v1/object/".length);
      if (req.method === "POST") {
        photoObjects.set(storagePath, bytes);
        return send({ Key: "product-drafts/" + storagePath });
      }
      if (req.method === "GET" && photoObjects.has(storagePath)) {
        res.writeHead(200, { "Content-Type": storagePath.endsWith(".mp4") ? "video/mp4" : "image/webp" });
        res.end(photoObjects.get(storagePath));
        return;
      }
    }
    const args = bytes.length ? JSON.parse(bytes.toString()) : {};
    if (path === "/storage/v1/object/review-media" && req.method === "DELETE" && actor === "service") {
      for (const prefix of args.prefixes ?? []) photoObjects.delete("review-media/" + prefix);
      return send([]);
    }
    if (maxOnly && path === "/pipeline") {
      return send(args.map(command => {
        const limit = Number(command.at(-4));
        return {result: [limit - 1, limit]};
      }));
    }
    if (maxOnly && ["/auth/v1/otp", "/auth/v1/verify"].includes(path)) {
      if (args.phone !== "+79990000001") return send({message:"unknown test phone"},400);
      if (path.endsWith("/otp")) return send({});
      if (args.type !== "sms" || args.token !== "246810") return send({message:"invalid test code"},403);
      return send({access_token:"owner-test",refresh_token:"test-only",token_type:"bearer",expires_in:3600,
        user:{id:owner,phone:args.phone,aud:"authenticated",role:"authenticated"}});
    }
    if (maxOnly && path === "/rest/v1/user_consents" && req.method === "POST") {
      for (const row of args) {
        assert.equal(row.user_id, actor);
        await sql(`insert into public.user_consents(user_id,consent_type,document_version)
          values(${quote(actor)},${quote(row.consent_type)},${quote(row.document_version)}) on conflict do nothing`,actor);
      }
      return send([]);
    }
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
      if (["submit_shop_order", "submit_shop_cart"].includes(name) && result?.code === "ok" && loseShopResponse && (process.env.LAKOMIO_SHOP_ONLY === "1" || process.env.LAKOMIO_CART_ONLY === "1")) {
        loseShopResponse = false;
        return send({ message: "shop reply lost after commit" }, 400);
      }
      if (name === "create_manual_order" && result && loseCreateResponse) {
        loseCreateResponse = false;
        return send({ message: "simulated response lost after commit" }, 400);
      }
      if (name === "create_workshop_task" && result && loseTaskResponse) {
        loseTaskResponse = false;
        return send({ message: "simulated task response lost after commit" }, 400);
      }
      if (name === "repeat_order" && result?.code === "ok" && loseRepeatResponse) {
        loseRepeatResponse = false;
        return send({ message: "repeat reply lost after commit" }, 400);
      }
      if (name === "reschedule_order" && result === "ok" && loseRescheduleResponse) {
        loseRescheduleResponse = false;
        return send({ message: "reschedule reply lost after commit" }, 400);
      }
      if (name === "save_order_calculation" && result === "ok" && loseCalculationResponse) {
        loseCalculationResponse = false;
        await sql(
          `update public.private_recipes set data=data||'{"extra":"50"}'::jsonb where product_id=${quote(args.p_item)}`,
          "root"
        );
        return send({ message: "calculation reply lost after commit and source changed" }, 400);
      }
      if (name === loseStockReply && result === "ok") {
        loseStockReply = undefined;
        return send({ message: "stock reply lost after commit" }, 400);
      }
      if (name === "record_purchase" && losePurchaseResponse && result === "ok") {
        losePurchaseResponse = false;
        return send({ message: "purchase reply lost after commit" }, 400);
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
      else if (name === "products")
        base = `select p.*,jsonb_build_object('id',s.id,'slug',s.slug,'display_name',s.display_name,'status',s.status,'cities',jsonb_build_object('id',c.id)) as sellers,
        (select coalesce(jsonb_agg(f),'[]'::jsonb) from public.product_photos f where f.product_id=p.id) as product_photos
        from public.products p join public.sellers s on s.id=p.seller_id join public.cities c on c.id=s.city_id`;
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
      ...(maxOnly ? {
        LAKOMIO_MAX_SIMULATION: "1",
        UPSTASH_REDIS_REST_URL: "http://127.0.0.1:54321",
        UPSTASH_REDIS_REST_TOKEN: "test-only",
      } : {}),
    },
    stdio: "inherit",
  }
);
let browser;
let activePage;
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
          timezoneId: "America/New_York",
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
    activePage = page;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const shot = async (name, target = page) => {
      await target.bringToFront();
      await target.waitForLoadState("networkidle");
      await expect(target.locator("h1").first()).toBeVisible();
      await expect(target.locator("form fieldset[disabled]")).toHaveCount(0);
      const transferDialog = target.getByRole("dialog", { name: "Перенести дату", exact: true });
      if (new URL(target.url()).pathname === "/seller/cabinet" && !(await transferDialog.isVisible()) && !name.startsWith("launch"))
        await expect(
          target.getByRole("heading", { name: "Мастер Анна", exact: true })
        ).toBeVisible();
      if (name.startsWith("today") || name.startsWith("task-"))
        await expect(
          target.getByRole("region", { name: "Дела мастера", exact: true })
        ).toBeVisible();
      await target.evaluate(async () => {
        window.scrollTo(0, 0);
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        await Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {}))
        );
      });
      if (
        process.env.LAKOMIO_AXE_PATH &&
        /^(shop|customers|launch|today|calendar|repeat|reschedule|cost|purchase|materials)/.test(name)
      ) {
        await target.addScriptTag({ path: process.env.LAKOMIO_AXE_PATH });
        const report = await target.evaluate(async () => window.axe.run());
        if (process.env.LAKOMIO_QA_OUTPUT) {
          await mkdir(process.env.LAKOMIO_QA_OUTPUT, { recursive: true });
          await writeFile(
            `${process.env.LAKOMIO_QA_OUTPUT}/${width}-${name}-axe.json`,
            JSON.stringify(report.violations, null, 2)
          );
        }
        if (report.violations.length && process.env.LAKOMIO_QA_OUTPUT) {
          await target.screenshot({path:`${process.env.LAKOMIO_QA_OUTPUT}/${width}-${name}-axe-failure.png`,fullPage:true});
        }
        assert.deepEqual(report.violations, [], "accessibility violations");
      }
      assert.equal(
        await target.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        "horizontal overflow"
      );
      if (process.env.LAKOMIO_QA_OUTPUT) {
        await mkdir(process.env.LAKOMIO_QA_OUTPUT, { recursive: true });
        if (name.startsWith("shop-cart") || ["shop-grid", "shop-buy-dialog", "shop-pastry-variant", "shop-pastry-total"].includes(name))
          await target.screenshot({ path: `${process.env.LAKOMIO_QA_OUTPUT}/${width}-${name}-viewport.png` });
        await target.screenshot({
          path: `${process.env.LAKOMIO_QA_OUTPUT}/${width}-${name}.png`,
          fullPage: true,
        });
      }
    };
    if (maxOnly) {
      await checkMaxNewOrder({page, context, buyerContext, otherContext, app, shot, day, width, rpc, scalar, sql, quote, shop, owner, buyer});
      await Promise.all(contexts.map(ctx => ctx.close()));
      continue;
    }
    if (process.env.LAKOMIO_CART_ONLY === "1") {
      await checkStorefrontCart({ ownerContext: context, buyerContext, otherContext, adminContext, app, shot, day: await scalar("current_date+55"), width, rpc, scalar, sql, quote, shop, owner, buyer });
      await Promise.all(contexts.map(ctx => ctx.close()));
      continue;
    }
    if (process.env.LAKOMIO_SHOP_ONLY === "1") {
      await checkStorefrontShop({ ownerContext: context, buyerContext, otherContext, adminContext, app, shot, day: await scalar("current_date+55"), width, rpc, scalar, sql, quote, shop, owner, buyer });
      await Promise.all(contexts.map(ctx => ctx.close()));
      continue;
    }
    await checkSellerLaunch({
      buyerContext,
      ownerContext: context,
      context: otherContext,
      app,
      shot,
      day: await scalar("current_date+42"),
      width,
    });
    await checkPurchases({
      page,
      app,
      width,
      context,
      otherContext,
      owner,
      shot,
      rpc,
      scalar,
      quote,
      loseStockReply: () => {
        loseStockReply = "count_material";
      },
      loseReply: () => {
        losePurchaseResponse = true;
      },
    });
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
    await expect
      .poll(() => scalar(`(select stage from public.inquiries where brief=${quote(second)})`), {
        timeout: 15000,
        message: "handover committed in PostgreSQL",
      })
      .toBe("completed");
    await expect(card(second).getByText("Выдан", { exact: true }).first()).toBeVisible({
      timeout: 15000,
    });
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
    await page.getByRole("link", { name: "← К списку клиентов", exact: true }).tap();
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
    // Today/tasks use the same actual DB/RLS with two independent mobile sessions.
    const localToday = await scalar("(now() at time zone 'Europe/Moscow')::date");
    const localTomorrow = await scalar("(now() at time zone 'Europe/Moscow')::date+1");
    const yesterday = await scalar("(now() at time zone 'Europe/Moscow')::date-1");
    const addOrder = async (label, date) =>
      rpc("create_manual_order", {
        p_token: randomUUID(),
        p_customer: contactId,
        p_name: "",
        p_phone: null,
        p_contact: null,
        p_preferences: "",
        p_source: "phone",
        p_date: date,
        p_time: null,
        p_portions: null,
        p_brief: label,
        p_price: 500000,
      });
    const todayLabel = `Выдача сегодня ${width}`;
    const tomorrowLabel = `Выдача завтра ${width}`;
    const todayId = await addOrder(todayLabel, localToday);
    const tomorrowId = await addOrder(tomorrowLabel, localTomorrow);
    for (const id of [todayId, tomorrowId])
      assert.equal(
        await rpc("move_order", {
          p_id: id,
          p_from: "quoted",
          p_to: "confirmed",
          p_price: null,
          p_note: "Согласовано",
        }),
        "ok"
      );
    const cancelledId = await addOrder(`Отменён сегодня ${width}`, localToday);
    for (const [from, to, note] of [
      ["quoted", "confirmed", "Согласовано"],
      ["confirmed", "cancelled", "Отмена"],
    ])
      assert.equal(
        await rpc("move_order", {
          p_id: cancelledId,
          p_from: from,
          p_to: to,
          p_price: null,
          p_note: note,
        }),
        "ok"
      );
    await page.goto(app + "/seller/cabinet?tab=today");
    await expect(
      page
        .getByRole("region", { name: "Выдачи сегодня", exact: true })
        .getByText(todayLabel, { exact: true })
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Выдачи завтра", exact: true })
        .getByText(tomorrowLabel, { exact: true })
    ).toBeVisible();
    await expect(page.getByText(`Отменён сегодня ${width}`, { exact: true })).toHaveCount(0);
    await expect(page.getByText(second, { exact: true })).toHaveCount(0);
    await shot("today-handovers");
    await card(todayLabel).getByRole("link", { name: "Открыть заказ" }).tap();
    await expect(
      card(todayLabel).getByRole("button", { name: "Начать работу", exact: true })
    ).toBeVisible();
    await card(todayLabel).getByRole("link", { name: "Добавить дело", exact: true }).tap();
    const linkedTitle = `Уточнить украшение ${width}`;
    await page.getByLabel("Что сделать", { exact: true }).fill(linkedTitle);
    await page.getByLabel("Срок дела", { exact: true }).fill(localTomorrow + "T10:00");
    await page.getByRole("button", { name: "Добавить дело", exact: true }).tap();
    await expect(card(linkedTitle).getByRole("link", { name: "Связанный заказ" })).toBeVisible();
    // Lost reply after commit keeps token/input; repeat creates exactly one task.
    await page.goto(app + "/seller/cabinet?tab=today");
    await page.getByText("Новое дело", { exact: true }).tap();
    const taskTitle = `КупитьКоробку${"ДляТорта".repeat(10)}${width}`;
    await page.getByLabel("Что сделать", { exact: true }).fill(taskTitle);
    await page.getByLabel("Срок дела", { exact: true }).fill(yesterday + "T10:00");
    loseTaskResponse = true;
    await page.getByRole("button", { name: "Добавить дело", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "Ответ не получен" })).toBeVisible();
    await expect(page.getByLabel("Что сделать", { exact: true })).toHaveValue(taskTitle);
    await page.getByRole("button", { name: "Добавить дело", exact: true }).tap();
    await expect(card(taskTitle).getByText(/Просрочено/)).toBeVisible();
    const taskId = await scalar(
      `(select id from public.workshop_tasks where title=${quote(taskTitle)} and seller_id=${quote(shop)})`
    );
    assert.equal(
      await scalar(`(select count(*) from public.workshop_tasks where title=${quote(taskTitle)})`),
      1
    );
    await expect(page.getByRole("link", { name: "Просрочено дел: 1", exact: true })).toBeVisible();
    await shot("task-overdue");
    await page.getByRole("link", { name: "Просрочено дел: 1", exact: true }).tap();
    await expect(page).toHaveURL(/#tasks$/);
    await expect(
      card(taskTitle).getByRole("button", { name: "Выполнить", exact: true })
    ).toBeVisible();
    const device = await browser.newContext({
      storageState: await context.storageState(),
      viewport: { width, height: 812 },
      isMobile: true,
      hasTouch: true,
      timezoneId: "Asia/Tokyo",
    });
    const secondPage = await device.newPage();
    secondPage.on("pageerror", (error) => errors.push(error.message));
    await secondPage.goto(app + "/seller/cabinet?tab=today");
    const secondCard = secondPage
      .getByRole("article")
      .filter({ has: secondPage.getByText(taskTitle, { exact: true }) });
    await expect(secondCard.getByText(/Просрочено/)).toBeVisible();
    await secondCard.getByText("Перенести", { exact: true }).tap();
    await secondCard.getByLabel("Новый срок", { exact: true }).fill(localTomorrow + "T11:00");
    await secondCard.getByRole("button", { name: "Сохранить срок", exact: true }).tap();
    await expect(secondCard.locator('input[name="version"]').first()).toHaveValue("2");
    await card(taskTitle).getByRole("button", { name: "Выполнить", exact: true }).tap();
    await expect(card(taskTitle).getByRole("alert")).toContainText("другом устройстве");
    assert.equal(
      await scalar(`(select completed_at from public.workshop_tasks where id=${quote(taskId)})`),
      null
    );
    await page.getByRole("link", { name: "Обновить список", exact: true }).tap();
    await expect(card(taskTitle).getByText(/Просрочено/)).toHaveCount(0);
    await card(taskTitle).getByRole("button", { name: "Выполнить", exact: true }).tap();
    await expect(card(taskTitle)).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "Состояние дел" })
      .getByRole("link", { name: "Выполненные", exact: true })
      .tap();
    await expect(card(taskTitle).getByText(/Выполнено/)).toBeVisible();
    await expect(card(taskTitle).getByText("Перенести", { exact: true })).toHaveCount(0);
    await shot("task-done");
    await secondPage.reload();
    await expect(secondCard).toHaveCount(0);
    await device.close();
    // Both client kinds can own tasks without copying contacts into task payloads.
    for (const [kind, clientId, title] of [
      ["external", contactId, `Позвонить Марии ${width}`],
      ["account", buyer, `Ответить покупателю ${width}`],
    ]) {
      await page.goto(app + `/seller/cabinet?tab=clients&kind=${kind}&client=${clientId}`);
      await page.getByRole("link", { name: "Добавить дело", exact: true }).first().tap();
      await page.getByLabel("Что сделать", { exact: true }).fill(title);
      await page.getByLabel("Срок дела", { exact: true }).fill(localTomorrow + "T09:00");
      await page.getByRole("button", { name: "Добавить дело", exact: true }).tap();
      await expect(
        card(title).getByRole("link", { name: "Карточка клиента", exact: true })
      ).toBeVisible();
    }
    await page.goto(app + "/seller/cabinet?tab=today");
    await shot("today-tasks");
    // Issuing from Today opens the original state machine, then removes the handover.
    await card(todayLabel).getByRole("link", { name: "Открыть заказ", exact: true }).tap();
    for (const action of ["Начать работу", "Готов к выдаче", "Отметить выдачу"]) {
      await card(todayLabel).getByRole("button", { name: action, exact: true }).tap();
      await expect(
        card(todayLabel)
          .getByText(
            action === "Начать работу"
              ? "В работе"
              : action === "Готов к выдаче"
                ? "К выдаче"
                : "Выдан",
            { exact: true }
          )
          .first()
      ).toBeVisible();
    }
    await page.goto(app + "/seller/cabinet?tab=today");
    await expect(page.getByText(todayLabel, { exact: true })).toHaveCount(0);
    for (const ctx of [otherContext, buyerContext, adminContext]) {
      const denied = await ctx.request.get(app + `/seller/cabinet?tab=today&taskOrder=${todayId}`);
      assert.ok(!(await denied.text()).includes(linkedTitle));
    }
    // A second page keeps the task state filter and makes every saved task reachable.
    for (let n = 0; n < 20; n++)
      await rpc("create_workshop_task", {
        p_token: randomUUID(),
        p_title: `План ${String(n).padStart(2, "0")}`,
        p_due: localTomorrow + "T23:00",
        p_kind: "",
        p_link: null,
      });
    await page.reload();
    await page.getByRole("link", { name: "Следующие дела", exact: true }).tap();
    await expect(page.getByRole("link", { name: "Предыдущие дела", exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Состояние дел" })
        .getByRole("link", { name: "Активные", exact: true })
    ).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "Предыдущие дела", exact: true }).tap();
    const otherToday = await otherContext.request.get(app + "/seller/cabinet?tab=today");
    assert.ok(!(await otherToday.text()).includes(linkedTitle));
    console.log(
      `Today, private tasks, lost-reply retry, two devices, stale form, reschedule, completion and linked clients passed at ${width}px`
    );
    // Repeat + weekly rules/vacations share the live PostgreSQL capacity checks.
    const monday = await scalar("date_trunc('week',current_date+21)::date");
    const dateAt = async (n) => scalar(`${quote(monday)}::date+${n}`);
    const saturday = await dateAt(5);
    const tuesday = await dateAt(1);
    await rpc("set_day_limit", { p_day: localToday, p_slots: 10 });
    const openCalendar = async (date) => {
      await page.goto(app + `/seller/cabinet?tab=calendar&month=${date.slice(0, 7)}&day=${date}`);
      await page.getByText("Настроить расписание", { exact: true }).tap();
    };
    await openCalendar(monday);
    await page.getByLabel("Суббота", { exact: true }).uncheck();
    await page.getByLabel("Воскресенье", { exact: true }).uncheck();
    await page.getByLabel("Обычно заказов в день", { exact: true }).fill("2");
    await page.getByLabel("Заказов в неделю", { exact: true }).fill("3");
    await page.getByLabel("За сколько дней принимать заказ", { exact: true }).fill("1");
    await page.getByRole("button", { name: "Сохранить расписание", exact: true }).tap();
    await expect(page.locator('input[name="version"]').first()).toHaveValue("1");
    assert.equal(await rpc("booking_day", { p_slug: "manual-anna", p_day: saturday }), "closed");
    await page.getByLabel("Начало отпуска", { exact: true }).fill(monday);
    await page.getByLabel("Последний день отпуска", { exact: true }).fill(tuesday);
    await page.getByRole("button", { name: "Добавить отпуск", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Отменить отпуск", exact: true })).toBeVisible();
    assert.equal(await rpc("booking_day", { p_slug: "manual-anna", p_day: monday }), "closed");
    await shot("calendar-vacation");
    await page.getByRole("button", { name: "Отменить отпуск", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Отменить отпуск", exact: true })).toHaveCount(0);
    const scheduleDevice = await browser.newContext({
      storageState: await context.storageState(),
      viewport: { width, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const schedulePage = await scheduleDevice.newPage();
    await schedulePage.goto(
      app + `/seller/cabinet?tab=calendar&month=${monday.slice(0, 7)}&day=${monday}`
    );
    await schedulePage.getByText("Настроить расписание", { exact: true }).tap();
    await expect(schedulePage.getByLabel("Обычно заказов в день", { exact: true })).toHaveValue(
      "2"
    );
    await schedulePage.getByLabel("Обычно заказов в день", { exact: true }).fill("3");
    await schedulePage.getByRole("button", { name: "Сохранить расписание", exact: true }).tap();
    await expect(schedulePage.locator('input[name="version"]').first()).toHaveValue("2");
    await page.getByLabel("Обычно заказов в день", { exact: true }).fill("4");
    await page.getByRole("button", { name: "Сохранить расписание", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "другом устройстве" })).toBeVisible();
    await scheduleDevice.close();
    await page.goto(app + `/seller/cabinet?tab=orders&order=${manualId}`);
    await card(second).getByRole("link", { name: "Повторить заказ", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Повторить заказ", exact: true })).toBeVisible();
    await expect(page.getByLabel("Новая цена, ₽", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Новая дата выдачи", { exact: true })).toHaveValue("");
    const fillRepeat = async (date, label) => {
      await page.getByLabel("Что приготовить", { exact: true }).fill(label);
      await page.getByLabel("Новая дата выдачи", { exact: true }).fill(date);
      await page.getByLabel("Новая цена, ₽", { exact: true }).fill("4500,50");
      await page
        .getByLabel("Условия нового заказа", { exact: true })
        .fill("Новый самовывоз и оформление согласуем отдельно");
      await page.locator('input[name="checked"]').check();
    };
    const repeatedLabel = `Повтор из истории ${width}`;
    await fillRepeat(saturday, repeatedLabel);
    await expect(page.getByRole("status").filter({ hasText: "выходной или отпуск" })).toBeVisible();
    await page.getByRole("button", { name: "Записать повтор", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "выходной или отпуск" })).toBeVisible();
    await shot("repeat-closed-day");
    await page.getByLabel("Новая дата выдачи", { exact: true }).fill(monday);
    await expect(page.getByRole("status").filter({ hasText: "Дата доступна" })).toBeVisible();
    loseRepeatResponse = true;
    await page.getByRole("button", { name: "Записать повтор", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "Ответ не получен" })).toBeVisible();
    // Calendar changed after commit: retry must return the already saved order.
    await rpc("set_day_limit", { p_day: monday, p_slots: 0 });
    await page.getByRole("button", { name: "Записать повтор", exact: true }).tap();
    await expect(
      card(repeatedLabel).getByRole("link", { name: "Исходный заказ", exact: true })
    ).toBeVisible();
    assert.equal(
      await scalar(`(select count(*) from public.inquiries where brief=${quote(repeatedLabel)})`),
      1
    );
    const repeatedId = await scalar(
      `(select id from public.inquiries where brief=${quote(repeatedLabel)})`
    );
    assert.equal(
      await scalar(`(select price_kopecks from public.inquiries where id=${quote(repeatedId)})`),
      450050
    );
    const calendarClosed = await move(repeatedLabel, "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(calendarClosed.getByRole("alert")).toContainText("выходной или отпуск");
    await calendarClosed.getByRole("button", { name: "Закрыть", exact: true }).tap();
    await rpc("set_day_limit", { p_day: monday, p_slots: null });
    await move(repeatedLabel, "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(
      card(repeatedLabel).getByText("Подтверждён", { exact: true }).first()
    ).toBeVisible();
    await shot("repeat-created");
    for (const n of [1, 2]) {
      const id = await addOrder(`Недельная загрузка ${n}`, await dateAt(n));
      assert.equal(
        await rpc("move_order", {
          p_id: id,
          p_from: "quoted",
          p_to: "confirmed",
          p_price: null,
          p_note: "Согласовано",
        }),
        "ok"
      );
    }
    const thursday = await dateAt(3);
    await openCalendar(thursday);
    await expect(page.getByText("За неделю Пн–Вс занято 3 / 3.", { exact: true })).toBeVisible();
    await shot("calendar-week-full");
    await page.getByLabel("Начало отпуска", { exact: true }).fill(monday);
    await page.getByLabel("Последний день отпуска", { exact: true }).fill(tuesday);
    await page.getByRole("button", { name: "Добавить отпуск", exact: true }).tap();
    await expect(page.getByRole("alert").filter({ hasText: "уже принятые заказы" })).toBeVisible();
    await page.goto(app + `/seller/cabinet?tab=clients&kind=external&client=${contactId}`);
    await page.getByRole("link", { name: "Повторить заказ", exact: true }).first().tap();
    const clientRepeat = `Повтор из клиента ${width}`;
    await fillRepeat(thursday, clientRepeat);
    await page.getByRole("button", { name: "Записать повтор", exact: true }).tap();
    await expect(
      page.getByRole("alert").filter({ hasText: "неделю все места заняты" })
    ).toBeVisible();
    await page.getByLabel("Новая дата выдачи", { exact: true }).fill(await dateAt(7));
    await page.getByRole("button", { name: "Записать повтор", exact: true }).tap();
    await expect(card(clientRepeat)).toBeVisible();
    await move(clientRepeat, "Подтвердить заказ", (dialog) => dialog.getByRole("checkbox").check());
    const cancelledRepeat = await move(clientRepeat, "Отменить заказ", (dialog) =>
      dialog.getByLabel("Причина").fill("Клиент перенёс встречу")
    );
    await expect(cancelledRepeat).toBeHidden();
    assert.equal(
      await rpc("booking_day", { p_slug: "manual-anna", p_day: await dateAt(7) }),
      "open"
    );
    // Repeat a native client's handed-over order without giving the buyer a fabricated request.
    const nativeId = await scalar(
      `(select id from public.inquiries where brief='Запрос с витрины')`
    );
    // Keep this independent fixture outside the week of today/tomorrow handovers.
    await sql(
      `update public.inquiries set event_date=${quote(await dateAt(70))} where id=${quote(nativeId)}`,
      "root"
    );
    await rpc("set_day_limit", { p_day: day, p_slots: 2 });
    for (const [from, to] of [
      ["quoted", "confirmed"],
      ["confirmed", "in_production"],
      ["in_production", "ready"],
      ["ready", "completed"],
    ])
      assert.equal(
        await rpc("move_order", {
          p_id: nativeId,
          p_from: from,
          p_to: to,
          p_price: null,
          p_note: to === "confirmed" ? "Согласовано" : null,
        }),
        "ok"
      );
    await page.goto(app + `/seller/cabinet?tab=clients&kind=account&client=${buyer}`);
    await page.getByRole("link", { name: "Повторить заказ", exact: true }).first().tap();
    const nativeRepeat = `Повтор клиента Lakomio ${width}`;
    await fillRepeat(await dateAt(8), nativeRepeat);
    await page.getByRole("button", { name: "Записать повтор", exact: true }).tap();
    await expect(card(nativeRepeat)).toBeVisible();
    const nativeRepeatId = await scalar(
      `(select id from public.inquiries where brief=${quote(nativeRepeat)})`
    );
    assert.equal(
      await scalar(`(select customer_id from public.inquiries where id=${quote(nativeRepeatId)})`),
      null
    );
    assert.equal(
      await scalar(
        `(select repeat_customer_id from public.inquiries where id=${quote(nativeRepeatId)})`
      ),
      buyer
    );
    await card(nativeRepeat).getByRole("link", { name: "Карточка клиента", exact: true }).tap();
    await expect(card(nativeRepeat)).toBeVisible();
    for (const [ctx, url] of [
      [buyerContext, `/account/requests/${nativeRepeatId}`],
      [adminContext, `/admin/inquiries/${nativeRepeatId}`],
      [otherContext, `/seller/cabinet?tab=orders&repeat=${manualId}`],
    ]) {
      const denied = await ctx.request.get(app + url);
      assert.ok(!(await denied.text()).includes(nativeRepeat));
    }
    assert.equal(
      await scalar(
        `(select count(*) from public.external_customers where seller_id=${quote(shop)})`
      ),
      2
    );
    console.log(
      `Repeat from history/external/native client, changed calendar retry, weekly limit, vacations and two-device settings passed at ${width}px`
    );
    // Transfer the existing reservation without counting it twice in a full week.
    const thursdayMove = await dateAt(3);
    const fridayMove = await dateAt(4);
    const nextMonday = await dateAt(7);
    const linkedTask = await rpc("create_workshop_task", {
      p_token: randomUUID(),
      p_title: "Дело прежней даты",
      p_due: monday + "T10:00",
      p_kind: "order",
      p_link: repeatedId,
    });
    const taskBefore = await scalar(
      `(select due_at from public.workshop_tasks where id=${quote(linkedTask)})`
    );
    const transfer = async (date, reason) => {
      await page.getByRole("button", { name: "Перенести дату", exact: true }).tap();
      const dialog = page.getByRole("dialog", { name: "Перенести дату", exact: true });
      await dialog.getByLabel("Новая дата выдачи", { exact: true }).fill(date);
      await dialog.getByLabel("Причина переноса", { exact: true }).fill(reason);
      await dialog.getByRole("checkbox").check();
      return dialog;
    };
    await page.goto(app + `/seller/cabinet?tab=orders&order=${repeatedId}`);
    let transferDialog = await transfer(thursdayMove, "Клиент перенёс праздник");
    await expect(
      transferDialog.getByRole("status").filter({ hasText: "Новая дата доступна" })
    ).toBeVisible();
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog).toBeHidden();
    await expect(
      card(repeatedLabel).getByRole("heading", {
        name: thursdayMove.split("-").reverse().join("."),
        exact: true,
      })
    ).toBeVisible();
    await card(repeatedLabel).getByText("История заказа", { exact: true }).tap();
    await expect(card(repeatedLabel).getByText("Дата перенесена", { exact: true })).toBeVisible();
    await shot("reschedule-history");
    assert.equal(
      await scalar(`(select stage from public.inquiries where id=${quote(repeatedId)})`),
      "confirmed"
    );
    assert.equal(
      await scalar(`(select price_kopecks from public.inquiries where id=${quote(repeatedId)})`),
      450050
    );
    assert.equal(
      await scalar(
        `(select used from public.workshop_month(${quote(monday)}) where day=${quote(monday)})`,
        owner
      ),
      0
    );
    assert.equal(
      await scalar(
        `(select week_used from public.workshop_month(${quote(monday)}) where day=${quote(thursdayMove)})`,
        owner
      ),
      3
    );
    assert.equal(
      await scalar(`(select due_at from public.workshop_tasks where id=${quote(linkedTask)})`),
      taskBefore
    );
    // Daily limit, different full week, and vacation all reject without changing the order.
    await rpc("set_day_limit", { p_day: tuesday, p_slots: 1 });
    transferDialog = await transfer(tuesday, "Полный день");
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog.getByRole("alert")).toContainText("все места заняты");
    await shot("reschedule-blocked");
    for (const n of [14, 15, 16]) {
      const id = await addOrder(`Полная другая неделя ${n}`, await dateAt(n));
      assert.equal(
        await rpc("move_order", {
          p_id: id,
          p_from: "quoted",
          p_to: "confirmed",
          p_price: null,
          p_note: "Согласовано",
        }),
        "ok"
      );
    }
    await transferDialog.getByLabel("Новая дата выдачи", { exact: true }).fill(await dateAt(17));
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog.getByRole("alert")).toContainText("неделю все места заняты");
    const vacationDate = await dateAt(21);
    assert.equal(
      await rpc("add_workshop_vacation", {
        p_token: randomUUID(),
        p_from: vacationDate,
        p_to: vacationDate,
      }),
      "ok"
    );
    await transferDialog.getByLabel("Новая дата выдачи", { exact: true }).fill(vacationDate);
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog.getByRole("alert")).toContainText("выходной или отпуск");
    assert.equal(
      await scalar(`(select event_date from public.inquiries where id=${quote(repeatedId)})`),
      thursdayMove
    );
    await transferDialog.getByRole("button", { name: "Закрыть", exact: true }).tap();
    // Two actual sessions keep stale transfers from overwriting the new reservation.
    transferDialog = await transfer(nextMonday, "Первая старая форма");
    const moveDevice = await browser.newContext({
      storageState: await context.storageState(),
      viewport: { width, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const movePage = await moveDevice.newPage();
    await movePage.goto(app + `/seller/cabinet?tab=orders&order=${repeatedId}`);
    await movePage.getByRole("button", { name: "Перенести дату", exact: true }).tap();
    const remoteDialog = movePage.getByRole("dialog", { name: "Перенести дату", exact: true });
    await remoteDialog.getByLabel("Новая дата выдачи", { exact: true }).fill(fridayMove);
    await remoteDialog
      .getByLabel("Причина переноса", { exact: true })
      .fill("Согласовано на пятницу");
    await remoteDialog.getByRole("checkbox").check();
    await remoteDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(remoteDialog).toBeHidden();
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog.getByRole("alert")).toContainText("другом устройстве");
    await moveDevice.close();
    await page.reload();
    transferDialog = await transfer(nextMonday, "Повтор после потери ответа");
    loseRescheduleResponse = true;
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog.getByRole("alert")).toContainText("Ответ не получен");
    assert.equal(
      await rpc("move_order", {
        p_id: repeatedId,
        p_from: "confirmed",
        p_to: "in_production",
        p_price: null,
        p_note: null,
      }),
      "ok"
    );
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog).toBeHidden();
    assert.equal(
      await scalar(
        `(select count(*) from public.order_events where inquiry_id=${quote(repeatedId)} and kind='reschedule')`
      ),
      3
    );
    await expect(
      card(repeatedLabel).getByRole("button", { name: "Готов к выдаче", exact: true })
    ).toBeVisible();
    for (const action of ["Готов к выдаче", "Отметить выдачу"]) {
      await card(repeatedLabel).getByRole("button", { name: action, exact: true }).tap();
      await expect(
        card(repeatedLabel)
          .getByText(action === "Готов к выдаче" ? "К выдаче" : "Выдан", { exact: true })
          .first()
      ).toBeVisible();
    }
    await expect(
      card(repeatedLabel).getByRole("button", { name: "Перенести дату", exact: true })
    ).toHaveCount(0);
    await shot("reschedule-completed");
    const cancelledLabel = `Перенос и отмена ${width}`;
    const cancellationId = await addOrder(cancelledLabel, await dateAt(8));
    assert.equal(
      await rpc("move_order", {
        p_id: cancellationId,
        p_from: "quoted",
        p_to: "confirmed",
        p_price: null,
        p_note: "Согласовано",
      }),
      "ok"
    );
    await page.goto(app + `/seller/cabinet?tab=orders&order=${cancellationId}`);
    transferDialog = await transfer(await dateAt(9), "Согласовано на среду");
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog).toBeHidden();
    const cancellation = await move(cancelledLabel, "Отменить заказ", (dialog) =>
      dialog.getByLabel("Причина").fill("Клиент отменил встречу")
    );
    await expect(cancellation).toBeHidden();
    assert.equal(
      await scalar(
        `(select used from public.workshop_month(${quote(nextMonday)}) where day=${quote(await dateAt(9))})`,
        owner
      ),
      0
    );
    // Native buyers see the changed date, while internal reasons remain private.
    const publicTransferDate = await dateAt(28);
    const publicNewDate = await dateAt(29);
    const publicTransferLabel = `Публичный перенос ${width}`;
    await scalar(
      `public.submit_inquiry('manual-anna',${quote(buyer)},gen_random_uuid(),'+79990000003',${quote(publicTransferDate)},8,null,${quote(publicTransferLabel)})`
    );
    const publicTransferId = await scalar(
      `(select id from public.inquiries where brief=${quote(publicTransferLabel)})`
    );
    for (const [from, to, p_price, p_note] of [
      ["request_submitted", "quoted", 250000, "Самовывоз"],
      ["quoted", "confirmed", null, "Согласовано"],
    ])
      assert.equal(
        await rpc("move_order", {
          p_id: publicTransferId,
          p_from: from,
          p_to: to,
          p_price,
          p_note,
        }),
        "ok"
      );
    await page.goto(app + `/seller/cabinet?tab=orders&order=${publicTransferId}`);
    const privateReason = `Внутренняя причина ${width}`;
    transferDialog = await transfer(publicNewDate, privateReason);
    await transferDialog.getByRole("button", { name: "Сохранить новую дату", exact: true }).tap();
    await expect(transferDialog).toBeHidden();
    const buyerPage = await buyerContext.newPage();
    await buyerPage.goto(app + `/account/requests/${publicTransferId}`);
    await expect(buyerPage.getByText("Дата перенесена", { exact: true })).toBeVisible();
    await expect(buyerPage.getByText(privateReason, { exact: true })).toHaveCount(0);
    await shot("reschedule-buyer", buyerPage);
    await buyerPage.close();
    console.log(
      `Reschedule: own full week, daily/weekly/vacation rejection, history, stale device, lost reply, handover/cancel and buyer privacy passed at ${width}px`
    );
    // A real private recipe → guarded quote → immutable snapshot → handover.
    const productId = await rpc("save_item", {
      p_id: null,
      p_token: randomUUID(),
      p_title: `Медовик для расчёта ${width}`,
      p_description: "Домашний медовик для проверки расчёта заказа",
      p_price: 250000,
      p_hours: 24,
      p_weight: 2000,
      p_portions: 8,
    });
    const recipe = {
      lines: [
        {
          name: "Мука",
          grams: "200",
          rubKg: "62,55",
          allergens: "Пшеница",
          kcal: "",
          protein: "",
          fat: "",
          carbs: "",
        },
      ],
      yieldGrams: "250",
      extra: "10,50",
      method: "Закрытый способ приготовления",
      composition: "",
      allergens: "",
      manual: { kcal: "", protein: "", fat: "", carbs: "" },
    };
    await sql(
      `select public.save_recipe(${quote(owner)},${quote(productId)},${quote(recipe)}::jsonb,'Мука','Пшеница',null,false)`,
      "root"
    );
    await page.goto(app + `/seller/cabinet?tab=items&recipe=${productId}`);
    await page.getByRole("button", { name: "Добавить вид упаковки", exact: true }).tap();
    const packagingName = "Коробка 20 × 20";
    await page.getByLabel("Название упаковки 1", { exact: true }).fill(packagingName);
    await page.getByRole("button", { name: "Сохранить рецептуру", exact: true }).tap();
    await expect(page.getByRole("status").filter({ hasText: "Сохранено" })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Название упаковки 1", { exact: true })).toHaveValue(
      packagingName
    );
    recipe.packagingLines = [{ name: packagingName, pieces: "1" }];
    const longProduct = await rpc("save_item", {
      p_id: null,
      p_token: randomUUID(),
      p_title: "М".repeat(100),
      p_description: "Длинное название для мобильной проверки рецептов",
      p_price: 250000,
      p_hours: 24,
      p_weight: 2000,
      p_portions: 8,
    });
    await sql(
      `select public.save_recipe(${quote(owner)},${quote(longProduct)},${quote(recipe)}::jsonb,'Мука','Пшеница',null,false)`,
      "root"
    );
    const costLabel = `Расчёт публичного заказа ${width}`;
    await scalar(
      `public.submit_inquiry('manual-anna',${quote(buyer)},gen_random_uuid(),'+79990000003',current_date+45,8,null,${quote(costLabel)})`
    );
    const costId = await scalar(
      `(select id from public.inquiries where brief=${quote(costLabel)})`
    );
    await page.goto(app + `/seller/cabinet?tab=orders&order=${costId}`);
    await card(costLabel).getByRole("link", { name: "Рассчитать цену", exact: true }).tap();
    await page.getByRole("link", { name: `Медовик для расчёта ${width}`, exact: true }).tap();
    const costInputs = {
      weight: "2000",
      packaging: "150",
      delivery: "300",
      other: "50",
      hours: "2,5",
      hourly: "400",
      base: "2500",
      discount: "10",
    };
    await expect(page.getByLabel("Количество упаковки 1, шт.", { exact: true })).toHaveValue("8");
    const fillCost = async (target) => {
      await expect(target.getByLabel("Название упаковки 1", { exact: true })).toHaveValue(
        packagingName
      );
      await target.getByLabel("Количество упаковки 1, шт.", { exact: true }).fill("2");
      for (const [name, value] of Object.entries(costInputs))
        await target.locator(`input[name="${name}"]`).fill(value);
      await target
        .getByLabel("Условия предложения", { exact: true })
        .fill("2 кг, самовывоз, оформление согласовано");
      await target.locator('input[name="reviewed"]').check();
    };
    await fillCost(page);
    await expect(page.getByText("После скидки 10%:", { exact: false })).toContainText("2 250");
    await shot("cost-calculator");
    if (width === 375) {
      await page.setViewportSize({ width: 1280, height: 900 });
      await shot("cost-desktop-1280");
      await page.setViewportSize({ width, height: 812 });
    }
    const saveCost = page.getByRole("button", {
      name: "Сохранить расчёт и предложение",
      exact: true,
    });
    await page.locator('input[name="discount"]').fill("50");
    await expect(saveCost).toBeDisabled();
    await expect(
      page.getByRole("alert").filter({ hasText: "ниже расходов и труда" })
    ).toBeVisible();
    await shot("cost-discount-blocked");
    // Deliberately bypass the disabled button: the server must independently deny it.
    await saveCost.evaluate((button) => {
      button.disabled = false;
    });
    await saveCost.tap();
    await expect(page.getByRole("alert").filter({ hasText: "не может быть ниже" })).toBeVisible();
    assert.equal(
      await scalar(
        `(select count(*) from public.order_calculations where inquiry_id=${quote(costId)})`
      ),
      0
    );
    await page.locator('input[name="discount"]').fill("10");
    const costDevice = await context.newPage();
    await costDevice.goto(page.url());
    await fillCost(costDevice);
    // A recipe update while the form is open must not silently change its costs.
    await sql(
      `update public.private_recipes set data=data||'{"extra":"20"}'::jsonb where product_id=${quote(productId)}`,
      "root"
    );
    await saveCost.tap();
    await expect(
      page.getByRole("alert").filter({ hasText: "закупочные цены изменились" })
    ).toBeVisible();
    await shot("cost-stale-recipe");
    await sql(
      `update public.private_recipes set data=${quote(recipe)}::jsonb where product_id=${quote(productId)}`,
      "root"
    );
    loseCalculationResponse = true;
    await saveCost.tap();
    await expect(page.getByRole("alert").filter({ hasText: "Ответ не получен" })).toBeVisible();
    const firstCostId = await scalar(
      `(select calculation_id from public.inquiries where id=${quote(costId)})`
    );
    assert.ok(firstCostId);
    // Retry succeeds even though the fixture changed the source after the committed write.
    await saveCost.tap();
    await expect(card(costLabel)).toBeVisible();
    assert.equal(
      await scalar(
        `(select count(*) from public.order_calculations where inquiry_id=${quote(costId)})`
      ),
      1
    );
    await sql(
      `update public.private_recipes set data=${quote(recipe)}::jsonb where product_id=${quote(productId)}`,
      "root"
    );
    await costDevice
      .getByRole("button", { name: "Сохранить расчёт и предложение", exact: true })
      .tap();
    await expect(
      costDevice.getByRole("alert").filter({ hasText: "Статус изменился" })
    ).toBeVisible();
    await costDevice.close();
    const confirmationDevice = await context.newPage();
    await confirmationDevice.goto(app + `/seller/cabinet?tab=orders&order=${costId}`);
    await confirmationDevice.getByRole("button", { name: "Подтвердить заказ", exact: true }).tap();
    const oldConfirmation = confirmationDevice.getByRole("dialog", {
      name: "Подтвердить заказ",
      exact: true,
    });
    await oldConfirmation.getByRole("checkbox").check();
    // A second quote keeps both historical calculations.
    await card(costLabel).getByRole("link", { name: "Расчёт заказа", exact: true }).tap();
    await expect(page.getByLabel("Количество упаковки 1, шт.", { exact: true })).toHaveValue("2");
    for (const [name, value] of Object.entries(costInputs))
      await expect(page.locator(`input[name="${name}"]`)).toHaveValue(value);
    await fillCost(page);
    await page.locator('input[name="base"]').fill("2600");
    await page.getByRole("button", { name: "Сохранить расчёт и предложение", exact: true }).tap();
    await expect(card(costLabel)).toBeVisible();
    assert.equal(
      await scalar(
        `(select count(*) from public.order_calculations where inquiry_id=${quote(costId)})`
      ),
      2
    );
    await oldConfirmation.getByRole("button", { name: "Подтвердить заказ", exact: true }).tap();
    await expect(oldConfirmation.getByRole("alert")).toContainText("Статус изменился");
    assert.equal(
      await scalar(`(select stage from public.inquiries where id=${quote(costId)})`),
      "quoted"
    );
    await confirmationDevice.close();

    await card(costLabel).getByText("История заказа", { exact: true }).tap();
    await expect(
      card(costLabel).getByRole("link", { name: "Снимок расчёта", exact: true })
    ).toHaveCount(2);
    await page.goto(app + `/seller/cabinet?tab=orders&cost=${costId}&snapshot=${firstCostId}`);
    await expect(page.getByText("После скидки 10%:", { exact: false })).toContainText("2 250");
    await expect(
      page.getByRole("button", { name: "Сохранить расчёт и предложение", exact: true })
    ).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Упаковка в снимке" })).toContainText(
      packagingName + " · 2 шт."
    );
    await shot("cost-history");
    await page.getByRole("link", { name: "← К заказу", exact: true }).tap();
    const confirmCost = await move(costLabel, "Подтвердить заказ", (dialog) =>
      dialog.locator('input[type="checkbox"]').check()
    );
    await expect(confirmCost).toBeHidden();
    // Accepted pricing survives future purchase-price changes.
    await sql(
      `update public.private_recipes set data=data||'{"extra":"9999"}'::jsonb where product_id=${quote(productId)}`,
      "root"
    );
    await card(costLabel).getByRole("link", { name: "Расчёт заказа", exact: true }).tap();
    await expect(page.getByText("После скидки 10%:", { exact: false })).toContainText("2 340");
    await expect(
      page.getByRole("button", { name: "Сохранить расчёт и предложение", exact: true })
    ).toHaveCount(0);
    await shot("cost-accepted");
    await page.getByRole("link", { name: "← К заказу", exact: true }).tap();
    for (const action of ["Начать работу", "Готов к выдаче", "Отметить выдачу"]) {
      await card(costLabel).getByRole("button", { name: action, exact: true }).tap();
      await expect(card(costLabel).getByRole("button", { name: action, exact: true })).toBeHidden();
    }
    await expect(card(costLabel).getByText("Выдан", { exact: true }).first()).toBeVisible();
    await shot("cost-completed");
    const costBuyer = await buyerContext.newPage();
    await costBuyer.goto(app + `/account/requests/${costId}`);
    await expect(costBuyer.getByText("2 340", { exact: false }).first()).toBeVisible();
    const buyerHtml = await costBuyer.content();
    for (const secret of [
      "Закрытый способ приготовления",
      "168408",
      "rubKg",
      "order_calculations",
      firstCostId,
    ])
      assert.ok(!buyerHtml.includes(secret), secret + " leaked");
    await shot("cost-buyer", costBuyer);
    await costBuyer.close();
    for (const deniedContext of [otherContext, adminContext]) {
      const denied = await deniedContext.request.get(
        app + `/seller/cabinet?tab=orders&cost=${costId}&snapshot=${firstCostId}`
      );
      assert.ok(!(await denied.text()).includes("Закрытый способ приготовления"));
    }
    // Two actual connections serialize retries and competing quote revisions.
    const captured = (
      await rows(`select * from public.order_calculations where id=${quote(firstCostId)}`, owner)
    )[0];
    await sql(
      `update public.private_recipes set data=${quote(captured.recipe)}::jsonb where product_id=${quote(productId)}`,
      "root"
    );
    const manualCostLabel = `Ручной заказ с расчётом ${width}`;
    await page.goto(app + "/seller/cabinet?tab=orders");
    await page.getByText("Добавить ручной заказ", { exact: true }).tap();
    await page.getByLabel("Имя клиента", { exact: true }).fill(`Внешний клиент расчёта ${width}`);
    await page.getByLabel("Откуда заказ").selectOption("phone");
    await page.getByLabel("Что приготовить и условия").fill(manualCostLabel);
    await page.getByLabel("Дата выдачи", { exact: true }).fill(await dateAt(84));
    await page.getByRole("button", { name: "Записать заказ", exact: true }).tap();
    await expect(card(manualCostLabel)).toBeVisible();
    await card(manualCostLabel).getByRole("link", { name: "Рассчитать цену", exact: true }).tap();
    await page.getByRole("link", { name: `Медовик для расчёта ${width}`, exact: true }).tap();
    await fillCost(page);
    await page.getByRole("button", { name: "Сохранить расчёт и предложение", exact: true }).tap();
    await expect(card(manualCostLabel)).toBeVisible();
    await shot("cost-manual-quoted");
    const confirmedManualCost = await move(manualCostLabel, "Подтвердить заказ", (dialog) =>
      dialog.getByRole("checkbox").check()
    );
    await expect(confirmedManualCost).toBeHidden();
    const cancelledManualCost = await move(manualCostLabel, "Отменить заказ", (dialog) =>
      dialog.getByLabel("Причина").fill("Клиент отменил праздник")
    );
    await expect(cancelledManualCost).toBeHidden();
    await card(manualCostLabel).getByRole("link", { name: "Расчёт заказа", exact: true }).tap();
    await expect(page.getByText("После скидки 10%:", { exact: false })).toContainText("2 250");
    await expect(
      page.getByRole("button", { name: "Сохранить расчёт и предложение", exact: true })
    ).toHaveCount(0);
    await shot("cost-manual-cancelled");
    const raceId = await addOrder(`Гонка расчёта ${width}`, await dateAt(80));
    const quoteArgs = {
      p_actor: owner,
      p_id: raceId,
      p_item: productId,
      p_version: 1,
      p_token: randomUUID(),
      p_recipe: captured.recipe,
      p_input: captured.input,
      p_snapshot: captured.snapshot,
      p_note: captured.note,
      p_minimum: captured.minimum_kopecks,
      p_price: captured.price_kopecks,
    };
    assert.deepEqual(
      await Promise.all([
        rpc("save_order_calculation", quoteArgs, "service"),
        rpc("save_order_calculation", quoteArgs, "service"),
      ]),
      ["ok", "ok"]
    );
    assert.equal(
      await scalar(
        `(select count(*) from public.order_calculations where inquiry_id=${quote(raceId)})`
      ),
      1
    );
    const nextVersion = await scalar(
      `(select work_version from public.inquiries where id=${quote(raceId)})`
    );
    const revisions = await Promise.all([
      rpc(
        "save_order_calculation",
        { ...quoteArgs, p_version: nextVersion, p_token: randomUUID() },
        "service"
      ),
      rpc(
        "save_order_calculation",
        { ...quoteArgs, p_version: nextVersion, p_token: randomUUID() },
        "service"
      ),
    ]);
    assert.deepEqual(revisions.sort(), ["ok", "stale"]);
    assert.equal(
      await scalar(
        `(select count(*) from public.order_calculations where inquiry_id=${quote(raceId)})`
      ),
      2
    );
    await checkOrderMaterials({
      page,
      context,
      otherContext,
      app,
      width,
      dateAt,
      addOrder,
      rpc,
      rows,
      quote,
      owner,
      quoteArgs,
      shot,
      loseReply: () => {
        loseStockReply = "use_order_materials";
      },
    });
    await checkShoppingList({
      rows,
      owner,
      quote,
      page,
      app,
      width,
      dateAt,
      addOrder,
      rpc,
      quoteArgs,
      shot,
      otherContext,
      loseReply: () => {
        losePurchaseResponse = true;
      },
    });
    await checkCustomerSearch({
      sql,
      page,
      app,
      width,
      context,
      otherContext,
      owner,
      buyer,
      rpc,
      rows,
      scalar,
      quote,
      shot,
    });
    console.log(
      `Order costing, server floor, stale recipe/device, lost reply, history, privacy and handover passed at ${width}px`
    );
    assert.deepEqual(errors, []);
    await Promise.all(contexts.map((ctx) => ctx.close()));
    console.log(
      `Manual create/retry, shared capacity, cancellation, repeat, handover and private access passed at ${width}px`
    );
  }
  if (!maxOnly && process.env.LAKOMIO_SHOP_ONLY !== "1" && process.env.LAKOMIO_CART_ONLY !== "1") {
  const finalVersion = await scalar(
    `(select version from public.workshop_calendar where seller_id=${quote(shop)})`
  );
  assert.equal(
    await rpc("save_workshop_calendar", {
      p_days: [1, 2, 3, 4, 5, 6, 7],
      p_daily: null,
      p_weekly: null,
      p_notice: 0,
      p_version: finalVersion,
    }),
    "ok"
  );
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
  const newRepeatSource = await scalar(
    `(select id from public.inquiries where seller_id=${quote(shop)} and stage='completed' order by created_at desc,id limit 1)`
  );
  const repeatArgs = {
    p_source: newRepeatSource,
    p_token: randomUUID(),
    p_date: await scalar("current_date+200"),
    p_time: null,
    p_portions: 8,
    p_brief: "Конкурентный повтор",
    p_price: 150000,
    p_terms: "Новые условия",
  };
  const repetitions = await Promise.all([
    rpc("repeat_order", repeatArgs),
    rpc("repeat_order", repeatArgs),
  ]);
  assert.equal(repetitions[0].code, "ok");
  assert.deepEqual(repetitions[0], repetitions[1]);
  assert.equal(
    await scalar(
      `(select count(*) from public.order_events where inquiry_id=${quote(repetitions[0].id)})`
    ),
    1
  );
  assert.equal(
    await rpc(
      "save_workshop_calendar",
      {
        p_days: [1, 2, 3, 4, 5, 6, 7],
        p_daily: null,
        p_weekly: 1,
        p_notice: 0,
        p_version: await scalar(
          `(select version from public.workshop_calendar where seller_id=${quote(secondShop)})`
        ),
      },
      other
    ),
    "ok"
  );
  const raceMonday = await scalar("date_trunc('week',current_date+90)::date");
  const otherOrder = (date, label) =>
    rpc(
      "create_manual_order",
      { ...params, p_token: randomUUID(), p_date: date, p_brief: label },
      other
    );
  const weeklyOrders = await Promise.all([
    otherOrder(raceMonday, "Неделя A"),
    otherOrder(await scalar(`${quote(raceMonday)}::date+1`), "Неделя Б"),
  ]);
  const otherConfirm = (id) =>
    rpc(
      "move_order",
      { p_id: id, p_from: "quoted", p_to: "confirmed", p_price: null, p_note: "Согласовано" },
      other
    );
  assert.deepEqual((await Promise.all(weeklyOrders.map(otherConfirm))).sort(), ["ok", "week_full"]);
  const raceDate = await scalar(`${quote(raceMonday)}::date+7`);
  const racingOrder = await otherOrder(raceDate, "Отпуск против подтверждения");
  const closure = await Promise.all([
    otherConfirm(racingOrder),
    rpc(
      "add_workshop_vacation",
      { p_token: randomUUID(), p_from: raceDate, p_to: raceDate },
      other
    ),
  ]);
  assert.equal(closure.filter((value) => value === "ok").length, 1);
  assert.ok(closure.includes("closed") || closure.includes("busy"));
  console.log("Concurrent repeats, weekly last slot, and vacation/confirmation race passed");
  const taskArgs = {
    p_token: randomUUID(),
    p_title: "Одновременное дело",
    p_due: future + "T12:00",
    p_kind: "",
    p_link: null,
  };
  const taskIds = await Promise.all([
    rpc("create_workshop_task", taskArgs),
    rpc("create_workshop_task", taskArgs),
  ]);
  assert.ok(taskIds[0]);
  assert.equal(taskIds[0], taskIds[1]);
  const taskOutcomes = await Promise.all([
    rpc("change_workshop_task", {
      p_id: taskIds[0],
      p_version: 1,
      p_complete: false,
      p_due: future + "T13:00",
    }),
    rpc("change_workshop_task", { p_id: taskIds[0], p_version: 1, p_complete: true, p_due: null }),
  ]);
  assert.equal(taskOutcomes.filter((value) => value === "ok").length, 1);
  assert.ok(taskOutcomes.includes("stale") || taskOutcomes.includes("completed"));
  console.log("Concurrent task creation and complete/reschedule conflict passed");
  }
  if (maxOnly) await checkMaxRuntimeGate();
  assert.deepEqual(fixtureErrors, [], "fixture query failures");
} catch (error) {
  if (process.env.LAKOMIO_QA_OUTPUT && activePage && !activePage.isClosed()) {
    await mkdir(process.env.LAKOMIO_QA_OUTPUT, { recursive: true });
    await activePage
      .screenshot({ path: `${process.env.LAKOMIO_QA_OUTPUT}/failure.png`, fullPage: true })
      .catch(() => {});
    await writeFile(
      `${process.env.LAKOMIO_QA_OUTPUT}/failure-orders.json`,
      JSON.stringify(
        await rows(
          `select id,brief,stage,event_date,work_version from public.inquiries where seller_id=${quote(shop)}`,
          "root"
        ),
        null,
        2
      )
    ).catch(() => {});
  }
  throw error;
} finally {
  await browser?.close();
  child.kill("SIGTERM");
  api.closeAllConnections();
  await new Promise((resolve) => api.close(resolve));
  await clean();
}
