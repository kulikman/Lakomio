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
const draftProductId = "66666666-6666-4666-8666-666666666668";
const draftPhotoId = "77777777-7777-4777-8777-777777777778";
const photoId = "77777777-7777-4777-8777-777777777777";
const user = { id: adminId, aud: "authenticated", role: "authenticated", phone: "+79990000004" };
const testOtp = "123456";
const auth = {
  user,
  access_token: "test-only",
  refresh_token: "test-only",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
};
const cookie = "base64-" + Buffer.from(JSON.stringify(auth)).toString("base64url");
const targetUser = { id: userId, aud: "authenticated", role: "authenticated" };
const targetCookie =
  "base64-" +
  Buffer.from(
    JSON.stringify({
      ...auth,
      user: targetUser,
      access_token: "target-test",
      refresh_token: "target-test",
    })
  ).toString("base64url");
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
const manualInquiryId = "55555555-5555-4555-8555-555555555556";
const privateCrmMarker = "Приватный ручной заказ мастерской";
inquiries.push({
  ...inquiries[0],
  id: manualInquiryId,
  customer_id: null,
  external_customer_id: "55555555-5555-4555-8555-555555555557",
  brief: privateCrmMarker,
  phone: "+79990009988",
});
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
  {
    id: draftProductId,
    seller_id: sellerVerified,
    slug: "chernovik",
    title: "Черновой торт",
    description: "Черновик не должен открываться в модерации",
    price_kopecks: 100000,
    weight_grams: 700,
    portions: 4,
    lead_time_hours: 24,
    status: "draft",
    published_at: null,
    created_at: "2026-12-19T09:00:00Z",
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
  {
    id: draftPhotoId,
    product_id: draftProductId,
    alt: "Черновой торт",
    position: 0,
    managed: true,
    storage_path: `products/${draftProductId}/${draftPhotoId}.webp`,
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
  {
    product_id: draftProductId,
    composition: "Секретный черновик",
    allergens: "Орехи",
    nutrition: null,
  },
];
const reviewId = "88000000-0000-4000-8000-000000000001";
const reviewRows = [{ id: reviewId, stars: 4, body: "Подтверждённый отзыв покупателя", status: "published", created_at: "2026-12-25T10:00:00Z", moderation_reason: null, display_name: "Пирожные Анны", slug: "anna", media: [] }];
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
    if (value === "not.is.null") {
      result = result.filter((row) => row[field] != null);
    } else if (value.startsWith("eq.")) {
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

  if (path === "/pipeline") {
    const commands = JSON.parse(body);
    return send(
      commands.map((command) => {
        // The sliding-window call ends with the limit, timestamp, window, and increment.
        const limit = Number(command.at(-4));
        return { result: [limit - 1, limit] };
      })
    );
  }
  if (path === "/auth/v1/otp" || path === "/auth/v1/verify") {
    const { phone, token, type } = JSON.parse(body);
    if (phone !== user.phone) return send({ message: "unknown test phone" }, 400);
    if (path === "/auth/v1/otp") return send({});
    if (token !== testOtp || type !== "sms") return send({ message: "invalid test OTP" }, 403);
    return send({ ...auth, expires_in: 3600 });
  }
  if (path === "/auth/v1/user") {
    if (req.headers.authorization === "Bearer target-test") return send(targetUser);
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
  if (path === "/rest/v1/rpc/admin_shop_reviews") return send(reviewRows);
  if (path === "/rest/v1/rpc/admin_moderate_review") {
    const p = JSON.parse(body || "{}"); const row = reviewRows.find(r => r.id === p.p_id);
    if (!row || row.status !== p.p_from) return send("stale");
    row.status = p.p_to; row.moderation_reason = p.p_reason; return send("ok");
  }
  if (["/rest/v1/shop_fulfillment", "/rest/v1/shop_options", "/rest/v1/storefront_orders", "/rest/v1/shop_reviews"].includes(path)) return send([]);
  if (path === "/rest/v1/rpc/admin_inquiry") {
    const id = JSON.parse(body || "{}").p_id;
    const row = inquiries.find((item) => item.id === id);
    if (!row || row.customer_id === null) return send([]);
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
    if (p.p_inquiry === manualInquiryId) return send(null);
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
  if (path === "/rest/v1/rpc/admin_set_role") {
    const { p_user, p_role, p_action, p_reason } = JSON.parse(body);
    assert.equal(p_user, userId);
    assert.equal(p_role, "moderator");
    assert.equal(p_reason, "Проверка роли");
    if (p_action === "grant") {
      roles.push({ user_id: p_user, role: p_role, granted_at: "2026-12-25T10:00:00Z" });
    } else {
      assert.equal(p_action, "revoke");
      const index = roles.findIndex((entry) => entry.user_id === p_user && entry.role === p_role);
      assert.ok(index >= 0);
      roles.splice(index, 1);
    }
    return send("ok");
  }
  if (path === "/rest/v1/profiles") return sendRows(filterRows(profiles, search));
  if (path === "/rest/v1/user_roles") return sendRows(filterRows(roles, search));
  if (path === "/rest/v1/rpc/my_inquiries") return send([]);
  if (path === "/rest/v1/notifications" && req.method === "HEAD") {
    res.setHeader("Content-Range", "*/0");
    return res.end();
  }
  if (path === "/rest/v1/user_consents")
    return sendRows(
      filterRows(
        [userId, adminId].flatMap((id) => consents.map((c) => ({ ...c, user_id: id }))),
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
  if (path === "/rest/v1/audit_logs" && req.method === "POST") return send(null, 201);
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
  UPSTASH_REDIS_REST_URL: "http://127.0.0.1:54321",
  UPSTASH_REDIS_REST_TOKEN: "test-only",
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
  const pages = [
    ["/admin", "Заявки кондитеров"],
    ["/admin/sellers", "Пирожные Анны"],
    ["/admin/sellers/" + sellerVerified, "Проверено"],
    ["/admin/users?q=" + encodeURIComponent("Алёна"), "Алёна"],
    ["/admin/users?user=" + userId, "Показать телефон"],
    ["/admin/inquiries", "Запросы и заказы"],
    ["/admin/inquiries/" + inquiryId, "Сводка запроса"],
    ["/admin/audit", "seller.verification_submitted"],
    ["/admin/reviews", "Подтверждённый отзыв покупателя"],
    ["/admin/content", "Вишнёвый торт"],
    ["/admin/content?product=" + productId, "Этикетка"],
    ["/admin/finance", "Раздел появится после подключения платежей"],
  ];
  for (const [path, phrase] of pages) {
    const res = await fetch(app + path, { headers });
    const text = await res.text();
    console.log(path, res.status, text.includes(phrase));
    assert.equal(res.status, 200, path);
    assert.ok(text.includes(phrase), path + " missing " + phrase);
    assert.ok(!text.includes("+79991234567"), path + " leaked full phone");
    assert.ok(!text.includes(manualInquiryId), path + " exposes private CRM");
    assert.ok(!text.includes(privateCrmMarker), path + " exposes private CRM text");
  }
  const privateAdmin = await fetch(app + "/admin/inquiries/" + manualInquiryId, { headers });
  const privateAdminBody = await privateAdmin.text();
  assert.ok(privateAdmin.status === 404 || privateAdminBody.includes("Страница не найдена"));
  assert.ok(!privateAdminBody.includes(privateCrmMarker));

  const expectedSections = {
    buyer: [],
    seller: [],
    support: ["sellers", "inquiries"],
    moderator: ["queue", "sellers", "inquiries", "audit", "content", "reviews"],
    finance: ["inquiries", "finance"],
    "support+finance": ["sellers", "inquiries", "finance"],
    "support+moderator": ["queue", "sellers", "inquiries", "audit", "content", "reviews"],
    "moderator+finance": ["queue", "sellers", "inquiries", "audit", "content", "reviews", "finance"],
  };
  const restrictedData = {
    queue: "Домашние торты",
    sellers: "Пирожные Анны",
    users: "Алёна",
    inquiries: "Пирожные Анны",
    audit: "seller.verification_submitted",
    content: "Вишнёвый торт",
    reviews: "Подтверждённый отзыв покупателя",
  };
  const actorRole = roles.find((entry) => entry.user_id === adminId);
  for (const [role, sections] of Object.entries(expectedSections)) {
    const [primaryRole, extraRole] = role.split("+");
    actorRole.role = primaryRole;
    if (extraRole) roles.push({ ...actorRole, role: extraRole });
    const privateResponse = await fetch(app + "/admin/inquiries/" + manualInquiryId, { headers });
    const privateBody = await privateResponse.text();
    assert.ok(
      privateResponse.status === 404 || privateBody.includes("Страница не найдена"),
      role + " opens private CRM"
    );
    assert.ok(!privateBody.includes(privateCrmMarker) && !privateBody.includes("+79990009988"));
    for (const [path, phrase] of pages) {
      const section = path === "/admin" ? "queue" : path.split(/[/?]/)[2];
      const response = await fetch(app + path, { headers, redirect: "manual" });
      const html = await response.text();
      const label = `${role} ${path}`;
      if (section === "queue" && !sections.includes("queue") && sections.includes("inquiries")) {
        assert.ok(
          (response.status === 307 && response.headers.get("location") === "/admin/inquiries") ||
            (response.status === 200 &&
              /http-equiv="refresh"[^>]+url=\/admin\/inquiries"/i.test(html)),
          label + " must redirect to requests"
        );
        assert.ok(!html.includes(restrictedData.queue), label + " exposes the moderation queue");
        continue;
      }
      if (!sections.includes(section)) {
        assert.ok(response.status === 404 || html.includes("Страница не найдена"), label);
        if (sections.length === 0) {
          assert.ok(!html.includes('data-workspace="admin"'), label + " exposes the admin shell");
        }
        const data =
          path === `/admin/inquiries/${inquiryId}` ? inquiries[0].brief : restrictedData[section];
        if (data) assert.ok(!html.includes(data), label + " exposes restricted data");
        continue;
      }
      assert.equal(response.status, 200, label);
      assert.ok(html.includes(phrase), label + " does not show permitted data");
      assert.ok(!html.includes("+79991234567"), label + " exposes the full phone");
      if (path === `/admin/inquiries/${inquiryId}`) {
        assert.ok(html.includes("+7 ••• ••• 45 67"), label + " does not mask the phone");
        assert.ok(!html.includes('href="/admin/users?'), label + " links to the user card");
        assert.equal(
          html.includes(`href="/admin/sellers/${sellerVerified}"`),
          role !== "finance",
          label
        );
      }
      if (path === "/admin/inquiries") {
        assert.equal(
          html.includes(`href="/admin/sellers/${sellerVerified}"`),
          role !== "finance",
          label + " seller link visibility"
        );
      }
      if (path === "/admin/audit") {
        assert.ok(!html.includes('href="/admin/users?'), label + " audit links to the user card");
      }
      if (path === `/admin/sellers/${sellerVerified}`) {
        const hasModerator = role.split("+").includes("moderator");
        assert.ok(!html.includes("Подтверждаю приостановку витрины"), label + " offers a write");
        assert.ok(!html.includes('href="/admin/users?'), label + " links to the user card");
        assert.equal(
          html.includes('href="/admin/audit?resource='),
          hasModerator,
          label + " audit link visibility"
        );
      }
    }
    if (sections.length > 0) {
      const firstPath = sections[0] === "queue" ? "/admin" : "/admin/" + sections[0];
      const navHtml = await (await fetch(app + firstPath, { headers })).text();
      const navHrefs = {
        queue: "/admin",
        sellers: "/admin/sellers",
        users: "/admin/users",
        inquiries: "/admin/inquiries",
        audit: "/admin/audit",
        content: "/admin/content",
        reviews: "/admin/reviews",
        finance: "/admin/finance",
      };
      for (const [section, href] of Object.entries(navHrefs)) {
        if (!sections.includes(section)) {
          assert.ok(!navHtml.includes(`href="${href}"`), `${role} nav links to ${section}`);
        }
      }
    }
    const photo = await fetch(app + "/admin/content/photo/" + photoId, { headers });
    assert.equal(photo.status, sections.includes("content") ? 200 : 404, `${role} photo`);
    await photo.arrayBuffer();
    if (extraRole) roles.pop();
  }
  actorRole.role = "admin";
  console.log("admin role matrix passed");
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

  const draftRes = await fetch(app + "/admin/content?product=" + draftProductId, { headers });
  const draftHtml = await draftRes.text();
  assert.equal(draftRes.status, 200);
  assert.ok(draftHtml.includes("Изделие не найдено"), "draft product detail must be unavailable");
  assert.ok(!draftHtml.includes("Черновой торт"), "draft product leaks into moderation");
  assert.ok(!draftHtml.includes("Секретный черновик"), "draft label leaks into moderation");
  const draftPhoto = await fetch(app + "/admin/content/photo/" + draftPhotoId, { headers });
  assert.equal(draftPhoto.status, 404, "draft photo must not be served by moderation");
  await draftPhoto.arrayBuffer();

  const adminInquiry = await fetch(app + "/admin/inquiries/" + inquiryId, { headers });
  const adminInquiryHtml = await adminInquiry.text();
  assert.equal(adminInquiry.status, 200);
  assert.ok(adminInquiryHtml.includes(`href="/admin/users?user=${userId}"`));
  assert.ok(adminInquiryHtml.includes(`href="/admin/sellers/${sellerVerified}"`));
  assert.ok(adminInquiryHtml.includes("+7 ••• ••• 45 67"));

  const photoRes = await fetch(app + "/admin/content/photo/" + photoId, { headers });
  assert.equal(photoRes.status, 200);
  assert.match(photoRes.headers.get("content-type") ?? "", /image\/webp/);

  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: key, value: cookie, url: app }]);
  const page = await context.newPage();
  const browserErrors = [];
  const watch = (target) => {
    target.on("pageerror", (error) => browserErrors.push("pageerror: " + error.message));
    target.on("console", (message) => {
      if (message.type() === "error") browserErrors.push("console: " + message.text());
    });
    target.on("requestfailed", (request) => {
      const reason = request.failure()?.errorText ?? "failed";
      if (reason === "net::ERR_ABORTED") return;
      browserErrors.push(
        "requestfailed: " +
          request.method() +
          " " +
          new URL(request.url()).pathname +
          " (" +
          reason +
          ")"
      );
    });
    target.on("response", (response) => {
      if (response.status() >= 500) {
        browserErrors.push("http " + response.status() + ": " + new URL(response.url()).pathname);
      }
    });
  };
  watch(page);
  page.setDefaultTimeout(15000);

  const homeLogo = page
    .locator('[data-workspace="admin"] header')
    .getByRole("link", { name: "Lakomio — главная", exact: true });
  async function checkAdminLogo() {
    assert.equal(await homeLogo.getAttribute("href"), "/");
    const image = homeLogo.getByRole("img", { name: "Lakomio", exact: true });
    assert.equal(await image.getAttribute("src"), "/brand/lakomio-logo.svg");
    assert.ok(await image.isVisible(), "admin header must show the shared logo");
  }

  const accountEntries = {};
  for (const role of ["support", "finance", "support+moderator"]) {
    const [primaryRole, extraRole] = role.split("+");
    actorRole.role = primaryRole;
    if (extraRole) roles.push({ ...actorRole, role: extraRole });
    await page.goto(app + "/account", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Админка", exact: true }).click();
    await page.waitForURL((url) => url.pathname.startsWith("/admin"));
    const heading = await page
      .getByRole("heading", { name: /^(Запросы и заказы|Заявки кондитеров|Страница не найдена)$/ })
      .innerText();
    await checkAdminLogo();
    accountEntries[role] = { path: new URL(page.url()).pathname, heading };
    if (extraRole) roles.pop();
  }
  actorRole.role = "admin";
  const requestsEntry = { path: "/admin/inquiries", heading: "Запросы и заказы" };
  assert.deepEqual(accountEntries, {
    support: requestsEntry,
    finance: requestsEntry,
    "support+moderator": { path: "/admin", heading: "Заявки кондитеров" },
  });
  console.log("support and finance open requests from the account");

  const otpEntries = {};
  for (const role of ["support", "finance"]) {
    actorRole.role = role;
    const loginContext = await browser.newContext();
    try {
      const login = await loginContext.newPage();
      watch(login);
      login.setDefaultTimeout(15000);
      await login.goto(app + "/admin", { waitUntil: "networkidle" });
      await login.waitForURL(
        (url) => url.pathname === "/login" && url.searchParams.get("to") === "/admin"
      );
      await login.getByLabel("Номер телефона").fill(user.phone);
      await login.getByRole("button", { name: "Получить код" }).click();
      await login.getByLabel("Код из SMS").fill(testOtp);
      await login.getByRole("button", { name: "Войти", exact: true }).click();
      await login.waitForURL((url) => url.pathname.startsWith("/admin"));
      const heading = await login
        .getByRole("heading", {
          name: /^(Запросы и заказы|Заявки кондитеров|Страница не найдена)$/,
        })
        .innerText();
      otpEntries[role] = { path: new URL(login.url()).pathname, heading };
    } finally {
      await loginContext.close();
    }
  }
  actorRole.role = "admin";
  assert.deepEqual(otpEntries, { support: requestsEntry, finance: requestsEntry });
  console.log("support and finance open requests after OTP from /admin");

  for (const path of [
    "/admin",
    "/admin/sellers",
    "/admin/sellers/" + sellerVerified,
    "/admin/users?user=" + userId,
    "/admin/inquiries",
    "/admin/inquiries/" + inquiryId,
    "/admin/audit",
    "/admin/reviews",
    "/admin/content?product=" + productId,
    "/admin/finance",
  ]) {
    await page.goto(app + path, { waitUntil: "networkidle" });
    await checkAdminLogo();
    assert.equal(await page.getByRole("main").count(), 1, path + " main landmarks");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log("mobile", path, { overflow });
    assert.ok(!overflow, path + " horizontal overflow");
  }

  await page.goto(app + "/admin", { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Разделы админки" });
  await nav.getByRole("link", { name: "Очередь заявок" }).focus();
  await page.keyboard.press("Tab");
  assert.equal(await nav.locator("a:focus").getAttribute("href"), "/admin/sellers");
  await page.keyboard.press("Enter");
  await page.waitForURL(app + "/admin/sellers");
  await page.goto(app + "/admin", { waitUntil: "networkidle" });
  const approve = page.getByRole("button", { name: "Подтвердить", exact: true }).first();
  await page.screenshot({ path: "/tmp/lakomio-app-admin-mobile.png", fullPage: true });
  await approve.click();
  const decision = page.getByRole("dialog", { name: "Подтвердить" });
  await decision.waitFor();
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})))
  );
  await page.screenshot({ path: "/tmp/lakomio-app-admin-panel.png" });

  assert.equal(
    await decision.evaluate((node) => getComputedStyle(node).animationDuration),
    "0.25s"
  );
  await page.keyboard.press("Escape");
  await decision.waitFor({ state: "hidden" });
  assert.equal(await approve.evaluate((node) => node === document.activeElement), true);
  assert.equal(
    await page.locator("body").evaluate((node) => getComputedStyle(node).backgroundColor),
    "rgb(247, 248, 249)"
  );

  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await approve.click();
    await decision.waitFor();
    assert.equal(
      await decision.evaluate((node) => getComputedStyle(node).animationName),
      width === 320 ? "workspace-enter" : "workspace-enter-desktop"
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false
    );
    await page.keyboard.press("Escape");
    await decision.waitFor({ state: "hidden" });
  }
  await page.setViewportSize({ width: 375, height: 812 });

  const targetHeaders = { cookie: key + "=" + targetCookie };
  const targetQueue = async () => {
    const response = await fetch(app + "/admin", { headers: targetHeaders });
    return response.text();
  };
  assert.ok((await targetQueue()).includes("Страница не найдена"));
  await page.goto(app + "/admin/users?user=" + userId, { waitUntil: "networkidle" });
  const grantButton = page.getByRole("button", { name: "Выдать роль", exact: true });
  const grantForm = page.locator("form").filter({ has: grantButton });
  await grantForm.locator('select[name="role"]').selectOption("moderator");
  await grantForm.getByLabel("Причина выдачи").fill("Проверка роли");
  await grantButton.click();
  await page.getByText("Роль выдана.", { exact: true }).waitFor();
  assert.ok((await targetQueue()).includes("Домашние торты"));
  const moderatorRole = page.locator("li").filter({
    has: page.getByText("Модератор", { exact: true }),
  });
  await moderatorRole.getByPlaceholder("Причина снятия").fill("Проверка роли");
  await moderatorRole.getByRole("button", { name: "Снять" }).click();
  await moderatorRole.waitFor({ state: "detached" });
  assert.ok((await targetQueue()).includes("Страница не найдена"));
  console.log("role grant and revoke take effect in the same session");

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
  assert.deepEqual(browserErrors, [], "browser errors: " + browserErrors.join("; "));
  console.log("admin browser passed");
} finally {
  child.kill();
  api.close();
  api.closeAllConnections();
  await browser?.close();
}
