import { expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function checkCustomerSearch({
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
  sql,
  quote,
  shot,
}) {
  const name = "Ирина, (VIP) 100%_.*";
  const client = await rpc("save_external_customer", {
    p_id: null,
    p_token: randomUUID(),
    p_name: name,
    p_phone: "+79991234567",
    p_contact: "@Irina(VIP)",
    p_preferences: "",
    p_version: null,
  });
  const old = await rpc("save_external_customer", {
    p_id: null,
    p_token: randomUUID(),
    p_name: "Давно не обращалась " + width,
    p_phone: null,
    p_contact: "@old_client",
    p_preferences: "",
    p_version: null,
  });
  const international = await rpc("save_external_customer", {
    p_id: null,
    p_token: randomUUID(),
    p_name: "Международный контакт",
    p_phone: "+85012345678",
    p_contact: null,
    p_preferences: "",
    p_version: null,
  });
  for (const [customer, offset] of [
    [client, 420],
    [client, 434],
    [old, 448],
    [international, 462],
  ]) {
    const id = await rpc("create_manual_order", {
      p_token: randomUUID(),
      p_customer: customer,
      p_name: "",
      p_phone: null,
      p_contact: null,
      p_preferences: "",
      p_source: "phone",
      p_date: await scalar("date_trunc('week',current_date)::date+" + offset),
      p_time: null,
      p_portions: 4,
      p_brief: "Медовик для поиска " + width,
      p_price: 200000,
    });
    for (const [from, to] of [
      ["quoted", "confirmed"],
      ["confirmed", "in_production"],
      ["in_production", "ready"],
      ["ready", "completed"],
    ])
      assert.equal(
        await rpc("move_order", {
          p_id: id,
          p_from: from,
          p_to: to,
          p_price: null,
          p_note: to === "confirmed" ? "Согласовано" : null,
        }),
        "ok"
      );
  }
  // Old activity exercises the time filter while keeping the order history intact.
  await sql(
    `update public.inquiries set created_at=now()-interval '120 days' where external_customer_id=${quote(old)}`,
    "root"
  );
  for (let i = 0; i < 24; i++) {
    await rpc("save_external_customer", {
      p_id: null,
      p_token: randomUUID(),
      p_name: "Поиск новой карточки " + String(i).padStart(2, "0"),
      p_phone: null,
      p_contact: "@new_client_" + i,
      p_preferences: "",
      p_version: null,
    });
  }
  await page.goto(app + "/seller/cabinet?tab=clients");
  await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  const search = async (query, segment = "all", days = "90") => {
    await page.getByLabel("Имя, телефон или контакт").fill(query);
    await page.getByLabel("Группа клиентов").selectOption(segment);
    await page.getByLabel("Период, дней").fill(days);
    await page.getByRole("button", { name: "Найти", exact: true }).tap();
  };
  await search("ирина, (vip) 100%_.*");
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await shot("customers-literal");
  await search("8 (999) 123-45-67");
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await search("+8 501 234 56 78", "new");
  await expect(
    page.getByRole("heading", { name: "Международный контакт", exact: true })
  ).toBeVisible();
  assert.equal(
    await rpc("save_customer", { p_customer: buyer, p_name: "Мария Lakomio", p_preferences: "" }),
    true
  );
  await search("мария lakomio");
  await expect(page.getByRole("heading", { name: "Мария Lakomio", exact: true })).toBeVisible();
  await search("@irina(vip)", "repeat", "30");
  const card = page
    .getByRole("link")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await card.tap();
  await expect(page.getByRole("heading", { name: "История заказов", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Повторить заказ", exact: true }).first().tap();
  await expect(page.getByRole("heading", { name: "Повторить заказ", exact: true })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "← К списку клиентов" }).tap();
  await expect(page.getByLabel("Имя, телефон или контакт")).toHaveValue("@irina(vip)");
  await expect(page.getByLabel("Группа клиентов")).toHaveValue("repeat");
  await expect(page.getByLabel("Период, дней")).toHaveValue("30");
  await search("Поиск новой карточки", "new");
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(20);
  await page.getByRole("link", { name: "Далее", exact: true }).tap();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(4);
  const first = page.getByRole("heading", { level: 3 }).first();
  await first.click();
  await page.getByRole("link", { name: "← К списку клиентов" }).tap();
  await expect(page).toHaveURL(/[?&]page=2(?:&|$)/);
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(4);
  await shot("customers-page-two");
  await search("Давно не обращалась", "inactive", "90");
  await expect(
    page.getByRole("heading", { name: "Давно не обращалась " + width, exact: true })
  ).toBeVisible();
  await shot("customers-inactive");
  await search("Давно не обращалась", "inactive", "180");
  await expect(page.getByText("Клиенты не найдены.", { exact: false })).toBeVisible();
  await search("zzzz-nobody");
  await expect(page.getByText("Клиенты не найдены.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Сбросить", exact: true }).tap();
  await expect(page.getByLabel("Имя, телефон или контакт")).toHaveValue("");
  await search("Первый клиент " + width);
  // A contact created in another workshop by the launch flow remains private.
  await expect(page.getByText("Клиенты не найдены.", { exact: false })).toBeVisible();
  await search("@Irina(VIP)", "repeat", "30");
  const remote = await context.browser().newContext({
    storageState: await context.storageState(),
    viewport: { width, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const second = await remote.newPage();
  await second.goto(page.url());
  await expect(second.getByRole("heading", { name, exact: true })).toBeVisible();
  await remote.close();
  const foreign = await otherContext.request.get(page.url());
  assert.ok(!(await foreign.text()).includes(name));
  await page.goto(app + "/seller/cabinet?tab=clients&days=999");
  await expect(page.getByRole("alert").filter({ hasText: "от 1 до 365" })).toBeVisible();
  assert.equal(
    (
      await rows(
        `select customer_id from public.my_customers() where customer_id=${quote(client)}`,
        owner
      )
    ).length,
    1
  );
  console.log(
    "Customer search, Unicode, formatted phone, segments, full-base paging and repeat passed at " +
      width +
      "px"
  );
}
