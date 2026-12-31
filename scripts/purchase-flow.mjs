import { expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Exercises the web UI against the same disposable PostgreSQL as the order workflow.
export async function checkPurchases({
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
  loseReply,
  loseStockReply,
}) {
  await page.goto(app + "/seller/cabinet?tab=orders");
  await page
    .getByRole("navigation", { name: "Кабинет кондитера" })
    .getByRole("link", { name: "Закупки", exact: true })
    .tap();
  await expect(page.getByText("Добавьте первую покупку", { exact: false })).toBeVisible();
  const add = page.getByRole("link", { name: "Добавить покупку" });
  const fill = async (kind, name, packs, size, total, unit) => {
    await page.getByLabel("Что купили").selectOption(kind);
    await page.getByLabel("Название позиции").fill(name);
    await page.getByLabel("Количество пачек").fill(packs);
    await page.getByLabel("В одной пачке").fill(size);
    await page.getByLabel("Единица фасовки").selectOption(unit);
    await page.getByLabel("Сумма за всю позицию").fill(total);
  };
  await add.tap();
  await fill("ingredient", "Масло", "2", "180", "440", "g");
  await expect(page.getByText(/Получено 360 г · 1 222,22 ₽ за кг/)).toBeVisible();
  await page.getByRole("button", { name: "Записать покупку" }).tap();
  await expect(page.getByRole("heading", { name: "История записи" })).toBeVisible();
  await page.getByRole("link", { name: "Посмотреть остатки" }).tap();
  await expect(page.getByRole("article").filter({ hasText: "Масло" })).toContainText("360 г");
  const butter = page.getByRole("article").filter({ hasText: "Масло" });
  await butter.getByText("Инвентаризация", { exact: true }).tap();
  await butter.getByLabel("Фактически на полке").fill("350,5");
  await butter.getByLabel("Причина пересчёта").fill("Взвесила после разморозки");
  await expect(butter.getByText("Меньше на 9,5 г")).toBeVisible();
  await shot("purchase-count");
  const secondDevice = await context.browser().newContext({
    storageState: await context.storageState(),
    viewport: { width, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const staleTab = await secondDevice.newPage();
  await staleTab.goto(page.url());
  const staleButter = staleTab.getByRole("article").filter({ hasText: "Масло" });
  await staleButter.getByText("Инвентаризация", { exact: true }).tap();
  await staleButter.getByLabel("Фактически на полке").fill("355");
  loseStockReply();
  const count = butter.getByRole("button", { name: "Сохранить пересчёт" });
  await count.tap();
  await expect(butter.getByRole("alert")).toContainText("Ответ не получен");
  await count.tap();
  await expect(page.getByRole("heading", { name: "История склада" })).toBeVisible();
  await expect(
    page.getByRole("article").filter({ hasText: "Взвесила после разморозки" })
  ).toHaveCount(1);
  await expect(page.getByText("Было 360 г · стало 350,5 г")).toBeVisible();
  await staleButter.getByRole("button", { name: "Сохранить пересчёт" }).tap();
  await expect(staleButter.getByRole("alert")).toContainText("Остаток уже изменился");
  await staleTab.reload();
  await expect(staleButter).toContainText("350,5 г");
  await secondDevice.close();
  await page.getByRole("link", { name: "Ввести начальный остаток" }).tap();
  await page.getByLabel("Название позиции").fill("Сливки");
  await page.getByLabel("Единица остатка").selectOption("ml");
  await page.getByLabel("Фактически на полке").fill("500");
  await page.getByRole("button", { name: "Сохранить пересчёт" }).tap();
  await expect(page.getByRole("heading", { name: "История склада" })).toBeVisible();
  await page.getByRole("link", { name: "Остатки", exact: true }).tap();
  await expect(page.getByRole("article").filter({ hasText: "Сливки" })).toContainText("500 мл");
  await expect(page.getByRole("article").filter({ hasText: "Сливки" })).toContainText(
    "цена пока неизвестна"
  );
  await add.tap();
  await fill("packaging", "Коробка 20 × 20", "1", "50", "1250", "pc");
  await page.getByLabel("Поставщик (необязательно)").fill("Оптовый склад упаковки");
  await shot("purchase-packaging");
  loseReply();
  const save = page.getByRole("button", { name: "Записать покупку" });
  await save.tap();
  await expect(page.getByRole("alert").filter({ hasText: "Ответ не получен" })).toBeVisible();
  await save.tap();
  await expect(page.getByRole("heading", { name: "История записи" })).toBeVisible();
  const detail = page.url();
  const id = new URL(detail).searchParams.get("receipt");
  assert.ok(id);
  assert.equal(
    await scalar(`(select count(*) from public.purchase_revisions where receipt_id=${quote(id)})`),
    1
  );
  // A second signed-in browser waits with version 1 while the first corrects it.
  const second = await context.browser().newContext({
    storageState: await context.storageState(),
    viewport: { width, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const old = await second.newPage();
  await old.goto(detail);
  await old.getByRole("link", { name: "Исправить покупку" }).tap();
  await page.getByRole("link", { name: "Исправить покупку" }).tap();
  await expect(page.getByLabel("Поставщик (необязательно)")).toHaveValue("Оптовый склад упаковки");
  await page.getByLabel("В одной пачке").fill("40");
  await page.getByLabel("Причина исправления").fill("Пересчитала коробки");
  await page.getByRole("button", { name: "Сохранить исправление" }).tap();
  await expect(page.getByText("Причина: Пересчитала коробки")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "версия 1" })).toContainText("50 шт.");
  await expect(page.getByRole("listitem").filter({ hasText: "версия 2" })).toContainText("40 шт.");
  await shot("purchase-history");
  await old.getByLabel("В одной пачке").fill("45");
  await old.getByLabel("Причина исправления").fill("Другая запись");
  await old.getByRole("button", { name: "Сохранить исправление" }).tap();
  await expect(old.getByRole("alert").filter({ hasText: "Покупка уже исправлена" })).toBeVisible();
  await second.close();
  await page.getByRole("link", { name: "Посмотреть остатки" }).tap();
  await expect(page.getByRole("heading", { name: "Остатки в мастерской" })).toBeVisible();
  await page.reload();
  const stock = page.getByRole("article").filter({ hasText: "Коробка 20 × 20" });
  await expect(stock).toContainText("40 шт.");
  await expect(stock).toContainText("31,25 ₽ за шт.");
  await shot("purchase-stock");
  await page.getByRole("link", { name: "Журнал покупок", exact: true }).tap();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page
    .getByRole("article")
    .filter({ hasText: "Коробка 20 × 20" })
    .getByRole("link", { name: "Открыть запись" })
    .tap();
  await expect(page.getByRole("listitem").filter({ hasText: "версия 2" })).toBeVisible();
  await page.getByRole("link", { name: "Записать следующую покупку этой позиции" }).tap();
  await expect(page.getByLabel("Название позиции")).toHaveValue("Коробка 20 × 20");
  await expect(page.getByLabel("В одной пачке")).toHaveValue("40");
  await expect(page.getByLabel("Сумма за всю позицию")).toHaveValue("");
  await expect(page.getByLabel("Поставщик (необязательно)")).toHaveValue("Оптовый склад упаковки");
  await page.getByLabel("Сумма за всю позицию").fill("750");
  await page.getByRole("button", { name: "Записать покупку" }).tap();
  await expect(page.getByRole("heading", { name: "История записи" })).toBeVisible();
  assert.notEqual(new URL(page.url()).searchParams.get("receipt"), id);
  await page.getByRole("link", { name: "Посмотреть остатки" }).tap();
  await expect(stock).toContainText("80 шт.");
  await expect(stock).toContainText("25 ₽ за шт.");
  const stranger = await otherContext.request.get(detail);
  assert.ok(!(await stranger.text()).includes("Оптовый склад упаковки"));
  const args = {
    p_token: randomUUID(),
    p_receipt: null,
    p_version: 0,
    p_day: "2026-01-03",
    p_kind: "ingredient",
    p_name: "Какао",
    p_supplier: "",
    p_packs: 1,
    p_unit: "g",
    p_size: 5000,
    p_amount: 10000,
    p_free: false,
    p_reason: "",
  };
  assert.deepEqual(
    await Promise.all([rpc("record_purchase", args, owner), rpc("record_purchase", args, owner)]),
    ["ok", "ok"]
  );
  const correct = () =>
    rpc(
      "record_purchase",
      {
        ...args,
        p_token: randomUUID(),
        p_receipt: args.p_token,
        p_version: 1,
        p_size: 6000,
        p_reason: "Проверен вес",
      },
      owner
    );
  assert.deepEqual((await Promise.all([correct(), correct()])).sort(), ["ok", "stale"]);
  console.log(
    `Purchase entry, weighted units, lost reply, correction history, concurrent edits and stock passed at ${width}px`
  );
}
