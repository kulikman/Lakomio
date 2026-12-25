import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const adminId = "00000000-0000-4000-8000-000000000004";
const userId = "00000000-0000-4000-8000-000000000003";
const sellerPending = "10000000-0000-4000-8000-000000000001";
const sellerVerified = "10000000-0000-4000-8000-000000000002";
const cityId = "44444444-4444-4444-8444-444444444444";
const inquiryId = "55555555-5555-4555-8555-555555555555";
const productId = "66666666-6666-4666-8666-666666666666";
const archivedProductId = "66666666-6666-4666-8666-666666666667";
const photoId = "77777777-7777-4777-8777-777777777777";
const user = { id: adminId, aud: "authenticated", role: "authenticated", phone: "+79990000004" };
const auth = {
  user,
  access_token: "test-only",
  refresh_token: "test-only",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
};
const cookie = "base64-" + Buffer.from(JSON.stringify(auth)).toString("base64url");
const key = "sb-127-auth-token";
const app = "http://127.0.0.1:34295";

const profiles = [
  { id: adminId, display_name: "Администратор" },
  { id: userId, display_name: "Алёна" },
  { id: "10000000-0000-4000-8000-000000000001", display_name: "Тест" },
];
const roles = [
  { user_id: adminId, role: "admin", granted_at: "2026-12-01T10:00:00Z" },
  { user_id: userId, role: "buyer", granted_at: "2026-12-01T10:00:00Z" },
  { user_id: userId, role: "seller", granted_at: "2026-12-02T10:00:00Z" },
];
const sellers = [
  {
    id: sellerPending,
    profile_id: "10000000-0000-4000-8000-000000000001",
    city_id: cityId,
    slug: "test-shop",
    display_name: "Тест",
    about: "Домашние торты",
    status: "pending",
    applied_at: "2026-12-20T10:00:00Z",
    verified_at: null,
    reviewed_by: null,
    reviewed_at: null,
    moderator_comment: null,
    created_at: "2026-12-20T10:00:00Z",
  },
  {
    id: sellerVerified,
    profile_id: userId,
    city_id: cityId,
    slug: "anna",
    display_name: "Пирожные Анны",
    about: "Торты ручной работы",
    status: "verified",
    applied_at: "2026-12-10T10:00:00Z",
    verified_at: "2026-12-11T10:00:00Z",
    reviewed_by: adminId,
    reviewed_at: "2026-12-11T10:00:00Z",
    moderator_comment: "Проверено",
    created_at: "2026-12-10T10:00:00Z",
  },
];
const cities = [{ id: cityId, name: "Волгоград", timezone: "Europe/Volgograd", active: true }];
const inquiries = [
  {
    id: inquiryId,
    seller_id: sellerVerified,
    customer_id: userId,
    phone: "+79991234567",
    event_date: "2027-01-15",
    portions: 8,
    budget_rub: 5000,
    brief: "Торт с вишней и шоколадом",
    stage: "quoted",
    price_kopecks: 250000,
    terms: "Доставка 15 января после 12:00",
    created_at: "2026-12-20T10:00:00Z",
  },
];
const events = [
  {
    id: 1,
    inquiry_id: inquiryId,
    stage: "clarification",
    price_kopecks: null,
    note: null,
    created_at: "2026-12-20T10:30:00Z",
    actor: userId,
  },
  {
    id: 2,
    inquiry_id: inquiryId,
    stage: "quoted",
    price_kopecks: 250000,
    note: "Условия",
    created_at: "2026-12-20T11:00:00Z",
    actor: userId,
  },
];
const products = [
  {
    id: productId,
    seller_id: sellerVerified,
    slug: "vishnevyi",
    title: "Вишнёвый торт",
    description: "Торт с вишней, шоколадом и сливками ручной работы",
    price_kopecks: 250000,
    weight_grams: 1200,
    portions: 8,
    lead_time_hours: 24,
    status: "published",
    published_at: "2026-12-21T10:00:00Z",
    created_at: "2026-12-21T09:00:00Z",
  },
  {
    id: archivedProductId,
    seller_id: sellerVerified,
    slug: "arhivnyi",
    title: "Архивный торт",
    description: "Архивное изделие с подтверждённой этикеткой",
    price_kopecks: 150000,
    weight_grams: 900,
    portions: 6,
    lead_time_hours: 24,
    status: "archived",
    published_at: null,
    created_at: "2026-12-20T09:00:00Z",
  },
];
const photos = [
  {
    id: photoId,
    product_id: productId,
    alt: "Торт с вишней",
    position: 0,
    managed: false,
    storage_path: `products/${productId}/${photoId}.webp`,
  },
];
const labels = [
  { product_id: productId, composition: "Вишня, сливки", allergens: "Молоко", nutrition: null },
  {
    product_id: archivedProductId,
    composition: "Шоколад, сливки",
    allergens: "Молоко",
    nutrition: null,
  },
];
const audits = [
  {
    id: 1,
    user_id: adminId,
    action: "seller.verification_submitted",
    resource: `seller:${sellerPending}`,
    metadata: { reason: "Заявка" },
    created_at: "2026-12-20T10:00:00Z",
  },
  {
    id: 2,
    user_id: null,
    action: "order.quoted",
    resource: `inquiry:${inquiryId}`,
    metadata: { price: 250000 },
    created_at: "2026-12-20T11:00:00Z",
  },
];
const consents = [
  { consent_type: "terms", document_version: "2026-12-13", accepted_at: "2026-12-01T10:00:00Z" },
  {
    consent_type: "personal_data",
    document_version: "2026-12-13",
    accepted_at: "2026-12-01T10:00:00Z",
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
    } else if (value.startsWith("gte.")) {
      result = result.filter((row) => String(row[field]) >= value.slice(4));
    } else if (value.startsWith("lte.")) {
      result = result.filter((row) => String(row[field]) <= value.slice(4));
    } else if (value.startsWith("like.")) {
      const pattern = value
        .slice(5)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/%/g, ".*");
      result = result.filter((row) => new RegExp("^" + pattern + "$").test(String(row[field])));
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

  if (path === "/auth/v1/user") {
    if (req.headers.authorization === "Bearer buyer-only") {
      return send({
        id: "00000000-0000-4000-8000-000000000005",
        aud: "authenticated",
        role: "authenticated",
      });
    }
    if (req.headers.authorization !== "Bearer test-only")
      return send({ message: "no session" }, 401);
    return send(user);
  }
  if (path.startsWith("/storage/v1/object/")) {
    res.setHeader("Content-Type", "image/webp");
    return res.end(
      Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vuUAAA=", "base64")
    );
  }
  if (path === "/rest/v1/rpc/admin_find_users") {
    const q = JSON.parse(body || "{}").p_query ?? "";
    if (!q.trim()) return send([]);
    return send([
      {
        id: userId,
        display_name: "Алёна",
        masked_phone: "+7 ••• ••• 45 67",
        created_at: "2026-12-01T10:00:00Z",
      },
    ]);
  }
  if (path === "/rest/v1/rpc/admin_user_card") {
    const id = JSON.parse(body || "{}").p_user;
    if (id !== userId) return send([]);
    return send([
      {
        id: userId,
        display_name: "Алёна",
        masked_phone: "+7 ••• ••• 45 67",
        avatar_url: null,
        city_name: "Волгоград",
        created_at: "2026-12-01T10:00:00Z",
        seller_id: sellerVerified,
        seller_status: "verified",
        seller_slug: "anna",
      },
    ]);
  }
  if (path === "/rest/v1/rpc/admin_inquiry") {
    const id = JSON.parse(body || "{}").p_id;
    const row = inquiries.find((item) => item.id === id);
    if (!row) return send([]);
    const seller = sellers.find((item) => item.id === row.seller_id);
    return send([
      {
        id: row.id,
        customer_id: row.customer_id,
        seller_id: row.seller_id,
        seller_profile_id: seller.profile_id,
        seller_display_name: seller.display_name,
        seller_slug: seller.slug,
        brief: row.brief,
        event_date: row.event_date,
        portions: row.portions,
        budget_rub: row.budget_rub,
        stage: row.stage,
        price_kopecks: row.price_kopecks,
        terms: row.terms,
        masked_phone: "+7 ••• ••• 45 67",
        created_at: row.created_at,
      },
    ]);
  }
  if (path === "/rest/v1/rpc/admin_reveal_inquiry_phone") {
    const p = JSON.parse(body || "{}");
    if (!String(p.p_reason ?? "").trim()) return send({ message: "reason" }, 400);
    audits.push({
      id: audits.length + 1,
      user_id: adminId,
      action: "admin.contact_revealed",
      resource: `inquiry:${p.p_inquiry}`,
      metadata: { reason: p.p_reason },
      created_at: "2026-12-25T10:00:00Z",
    });
    return send("+79991234567");
  }
  if (path === "/rest/v1/rpc/admin_set_seller_status") {
    const p = JSON.parse(body || "{}");
    const seller = sellers.find((item) => item.id === p.p_id);
    if (!seller) return send("missing");
    if (!String(p.p_reason ?? "").trim()) return send("invalid");
    seller.status = p.p_status;
    return send("ok");
  }
  if (path === "/rest/v1/profiles") return sendRows(filterRows(profiles, search));
  if (path === "/rest/v1/user_roles") return sendRows(filterRows(roles, search));
  if (path === "/rest/v1/user_consents")
    return sendRows(
      filterRows(
        consents.map((c) => ({ ...c, user_id: userId })),
        search
      )
    );
  if (path === "/rest/v1/cities") return sendRows(filterRows(cities, search));
  if (path === "/rest/v1/sellers") return sendRows(paginate(filterRows(sellers, search), search));
  if (path === "/rest/v1/inquiries") {
    const rows = filterRows(inquiries, search);
    return sendRows(paginate(rows, search));
  }
  if (path === "/rest/v1/order_events") {
    return sendRows(filterRows(events, search));
  }
  if (path === "/rest/v1/audit_logs") {
    return sendRows(paginate(filterRows(audits, search), search));
  }
  if (path === "/rest/v1/products") {
    return sendRows(paginate(filterRows(products, search), search));
  }
  if (path === "/rest/v1/product_photos") {
    return sendRows(filterRows(photos, search));
  }
  if (path === "/rest/v1/product_labels") {
    return sendRows(filterRows(labels, search));
  }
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
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "34295"],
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
  const guest = await fetch(app + "/admin", { redirect: "manual" });
  const guestBody = await guest.text();
  assert.ok(guest.status === 307 || guest.status === 200);
  assert.ok(
    guest.headers.get("location") === "/login?to=%2Fadmin" ||
      guest.headers.get("location") === "/login?to=/admin" ||
      guestBody.includes("/login?to=%2Fadmin") ||
      guestBody.includes("/login?to=/admin")
  );
  const buyerAuth = {
    user: {
      id: "00000000-0000-4000-8000-000000000005",
      aud: "authenticated",
      role: "authenticated",
    },
    access_token: "buyer-only",
    refresh_token: "buyer-only",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
  };
  const buyerCookie = "base64-" + Buffer.from(JSON.stringify(buyerAuth)).toString("base64url");
  const buyerRes = await fetch(app + "/admin", { headers: { cookie: key + "=" + buyerCookie } });
  const buyerBody = await buyerRes.text();
  assert.ok(
    buyerRes.status === 404 || buyerBody.includes("404") || buyerBody.includes("не найдена")
  );
  const guestPhoto = await fetch(app + "/admin/content/photo/" + photoId);
  assert.equal(guestPhoto.status, 404);

  const headers = { cookie: key + "=" + cookie };
  for (const [path, phrase] of [
    ["/admin", "Заявки кондитеров"],
    ["/admin/sellers", "Пирожные Анны"],
    ["/admin/sellers/" + sellerVerified, "Проверено"],
    ["/admin/users?q=" + encodeURIComponent("Алёна"), "Алёна"],
    ["/admin/users?user=" + userId, "Показать телефон"],
    ["/admin/inquiries", "Запросы и заказы"],
    ["/admin/inquiries/" + inquiryId, "Сводка запроса"],
    ["/admin/audit", "seller.verification_submitted"],
    ["/admin/content", "Вишнёвый торт"],
    ["/admin/content?product=" + productId, "Этикетка"],
    ["/admin/finance", "Раздел появится после подключения платежей"],
  ]) {
    const res = await fetch(app + path, { headers });
    const text = await res.text();
    console.log(path, res.status, text.includes(phrase));
    assert.equal(res.status, 200, path);
    assert.ok(text.includes(phrase), path + " missing " + phrase);
    assert.ok(!text.includes("+79991234567"), path + " leaked full phone");
  }
  const queueRes = await fetch(app + "/admin", { headers });
  const queueHtml = await queueRes.text();
  assert.ok(queueHtml.includes("Домашние торты"));
  assert.ok(queueHtml.includes("Волгоград"));

  const archivedRes = await fetch(app + "/admin/content?product=" + archivedProductId, {
    headers,
  });
  const archivedHtml = await archivedRes.text();
  assert.equal(archivedRes.status, 200);
  assert.ok(archivedHtml.includes("В архиве"));
  assert.ok(!archivedHtml.includes("На витрине ↗"), "archived product must not link to storefront");

  const photoRes = await fetch(app + "/admin/content/photo/" + photoId, { headers });
  assert.equal(photoRes.status, 200);
  assert.match(photoRes.headers.get("content-type") ?? "", /image\/webp/);

  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: key, value: cookie, url: app }]);
  const page = await context.newPage();
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 200)));
  page.setDefaultTimeout(15000);

  for (const path of [
    "/admin",
    "/admin/sellers",
    "/admin/sellers/" + sellerVerified,
    "/admin/users?user=" + userId,
    "/admin/inquiries",
    "/admin/inquiries/" + inquiryId,
    "/admin/audit",
    "/admin/content?product=" + productId,
    "/admin/finance",
  ]) {
    await page.goto(app + path, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log("mobile", path, { overflow });
    assert.ok(!overflow, path + " horizontal overflow");
  }

  await page.goto(app + "/admin/inquiries/" + inquiryId, { waitUntil: "networkidle" });
  await page.getByLabel("Причина показа телефона").fill("Обращение покупателя");
  await page.getByRole("button", { name: "Показать телефон" }).click();
  await page.getByText("+79991234567").waitFor();

  await page.goto(app + "/admin/sellers/" + sellerVerified, { waitUntil: "networkidle" });
  await page.getByLabel("Причина").fill("Нарушение правил");
  await page.getByLabel("Подтверждаю приостановку витрины").check();
  await page.getByRole("button", { name: "Приостановить" }).click();
  await page.getByText("Кондитер приостановлен.").waitFor();
  assert.equal(sellers.find((item) => item.id === sellerVerified).status, "suspended");
  console.log("admin browser passed");
} finally {
  await browser?.close();
  child.kill();
  api.close();
}
