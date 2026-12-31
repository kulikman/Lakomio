import { expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function checkShoppingList({
  page,
  app,
  width,
  dateAt,
  addOrder,
  rpc,
  quoteArgs,
  rows,
  owner,
  quote,
  shot,
  loseReply,
  otherContext,
}) {
  const from = await dateAt(133),
    to = await dateAt(147);
  const title = (day) => `Закупка ${day} · ${width}`;
  const ids = [];
  const receipts = () =>
    rows(
      "select receipt_id,quantity100,amount_kopecks from public.purchase_receipts() where kind='ingredient' and name='Мука'",
      owner
    );
  const reserves = () =>
    Promise.all(
      ids.map(async (id) => {
        const [item] = await rows(
          `select held100 from public.order_material_needs(${quote(id)}) where kind='ingredient' and name='Мука'`,
          owner
        );
        return item.held100;
      })
    );
  for (const day of [await dateAt(175), from, to]) {
    const id = await addOrder(title(day), day);
    ids.push(id);
    assert.equal(
      await rpc(
        "save_order_calculation",
        { ...quoteArgs, p_id: id, p_version: 1, p_token: randomUUID() },
        "service"
      ),
      "ok"
    );
    assert.equal(
      await rpc("move_order", {
        p_id: id,
        p_from: "quoted",
        p_to: "confirmed",
        p_note: "Согласовано",
        p_price: null,
        p_version: 2,
      }),
      "ok"
    );
  }
  assert.deepEqual(await reserves(), ["8000", "0", "0"]);
  const priorReceipts = await receipts();
  await page
    .getByRole("navigation", { name: "Кабинет кондитера" })
    .getByRole("link", { name: "Закупки", exact: true })
    .tap();
  await page.getByRole("link", { name: "Что докупить" }).tap();
  await page.getByLabel("Выдачи с").fill(from);
  await page.getByLabel("Выдачи по").fill(to);
  await page.getByRole("button", { name: "Показать список" }).tap();
  const flour = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Мука", exact: true }) });
  await expect(page.getByRole("article").first().getByRole("heading")).toHaveText("Мука");
  await expect(flour).toContainText(/Для других заказов к этой дате учтено ещё 1\s600 г/);
  await expect(flour).toContainText("Купить пачек: 4 · 320 ₽");
  await expect(flour).toContainText("Купить пачек: 1 · 80 ₽");
  await expect(page.getByText("Ориентир на закупку · 400 ₽")).toBeVisible();
  await flour.getByText("Для каких заказов?", { exact: true }).first().tap();
  await expect(flour.getByRole("link", { name: title(from) })).toBeVisible();
  await page.getByLabel("Когда купить").selectOption("2");
  const deadline = (await dateAt(131)).split("-").reverse().join(".");
  await expect(flour.getByText("Купить к " + deadline, { exact: true })).toBeVisible();
  await shot("purchase-plan");
  await flour.getByText("Принять покупку", { exact: true }).tap();
  await flour.getByLabel("Количество пачек").fill("2");
  await expect(flour.getByLabel("В одной пачке")).toHaveValue("1");
  await expect(flour.getByLabel("Единица фасовки")).toHaveValue("kg");
  await flour.getByLabel("Сумма за всю позицию").fill("170");
  const save = flour.getByRole("button", { name: "Записать полученное" });
  await shot("purchase-plan-receive");
  loseReply();
  await save.tap();
  await expect(flour.getByRole("alert")).toContainText("Ответ не получен");
  await save.tap();
  await expect(page.getByRole("link", { name: "Открыть запись покупки" })).toBeVisible();
  await expect(flour).toContainText(/На складе 2\s080 г/);
  await expect(flour).toContainText("Купить пачек: 2 · 170 ₽");
  await expect(page.getByText("Ориентир на закупку · 255 ₽")).toBeVisible();
  await expect(flour).toContainText("Купить пачек: 1 · 85 ₽");
  const savedId = new URL(page.url()).searchParams.get("received");
  const posted = await receipts();
  assert.equal(posted.length, priorReceipts.length + 1);
  assert.deepEqual(
    posted.find((r) => r.receipt_id === savedId),
    { receipt_id: savedId, quantity100: 200000, amount_kopecks: 17000 }
  );
  assert.deepEqual(await reserves(), ["160000", "48000", "0"]);
  await expect(page.getByLabel("Когда купить")).toHaveValue("2");
  await page.reload();
  await expect(flour.getByText("Купить к " + deadline, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Выдачи с")).toHaveValue(from);
  await expect(page.getByLabel("Выдачи по")).toHaveValue(to);
  await shot("purchase-plan-partial");
  const other = await otherContext.request.get(page.url());
  assert.ok(!(await other.text()).includes(title(from)));
  await page.getByRole("link", { name: "Открыть запись покупки" }).tap();
  await expect(page.getByRole("heading", { name: "История записи" })).toBeVisible();
  await expect(page.getByText(/2 × 1 кг = 2\s000 г/).first()).toBeVisible();
  console.log(
    `Shopping plan, protected reservations, dated packs, partial receipt and retry passed at ${width}px`
  );
}
