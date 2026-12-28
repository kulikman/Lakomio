import { expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function checkOrderMaterials({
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
  loseReply,
  shot,
}) {
  const ids = [],
    tabs = [page, await context.newPage()];
  const material = (tab, name) =>
    tab
      .getByRole("region", { name: "Потребность по рецепту" })
      .getByRole("listitem")
      .filter({ has: tab.getByText(name, { exact: true }) });
  const amount = async (tab, name, label, expected) => {
    const value = material(tab, name)
      .getByText(label, { exact: true })
      .locator("xpath=following-sibling::dd[1]");
    await expect.poll(async () => (await value.innerText()).replaceAll(/\s/g, "")).toBe(expected);
  };
  const cancel = async (tab) => {
    await tab.getByRole("button", { name: "Отменить заказ", exact: true }).tap();
    const dialog = tab.getByRole("dialog", { name: "Отменить заказ" });
    await dialog.getByLabel("Причина").fill("Клиент изменил планы");
    await dialog.getByRole("button", { name: "Отменить заказ", exact: true }).tap();
    await expect(dialog).toBeHidden();
  };
  assert.equal(
    await rpc("record_purchase", {
      p_token: randomUUID(),
      p_receipt: null,
      p_version: 0,
      p_day: "2026-01-03",
      p_kind: "ingredient",
      p_name: "Мука",
      p_supplier: "",
      p_packs: 1,
      p_unit: "kg",
      p_size: 100,
      p_amount: 8000,
      p_free: false,
      p_reason: "",
    }),
    "ok"
  );
  for (const [i, tab] of tabs.entries()) {
    const id = await addOrder(`Резерв ${i + 1} · ${width}`, await dateAt(105 + i * 14));
    ids.push(id);
    assert.equal(
      await rpc(
        "save_order_calculation",
        { ...quoteArgs, p_id: id, p_version: 1, p_token: randomUUID() },
        "service"
      ),
      "ok"
    );
    await tab.goto(app + `/seller/cabinet?tab=orders&order=${id}`);
    await amount(tab, "Мука", "Нужно", "1600г");
    await amount(tab, "Мука", "Свободно", "1000г");
    await amount(tab, "Мука", "Докупить", "600г");
    await amount(tab, "Коробка 20 × 20", "Нужно", "2шт.");
    if (!i) await shot("materials-forecast", tab);
    await tab.getByRole("button", { name: "Подтвердить заказ", exact: true }).tap();
    await tab.getByRole("dialog").getByRole("checkbox").check();
  }
  await Promise.all(
    tabs.map((tab) =>
      tab.getByRole("dialog").getByRole("button", { name: "Подтвердить заказ", exact: true }).tap()
    )
  );
  for (const tab of tabs) await expect(tab.getByRole("dialog")).toBeHidden();
  const balances = await Promise.all(
    ids.map((id) =>
      rows(
        `select held100 from public.order_material_needs(${quote(id)}) where kind='ingredient'`,
        owner
      )
    )
  );
  const winner = balances.findIndex((items) => items[0]?.held100 === "100000");
  assert.notEqual(winner, -1);
  const first = tabs[winner],
    second = tabs[1 - winner];
  await first.reload();
  await second.reload();
  await amount(first, "Мука", "В резерве заказа", "1000г");
  await amount(second, "Мука", "В резерве заказа", "0г");
  await amount(second, "Мука", "Докупить", "1600г");
  await amount(first, "Коробка 20 × 20", "В резерве заказа", "2шт.");
  await shot("materials-reserved", first);
  await cancel(first);
  await expect(first.getByText("Резерва по этому заказу нет.", { exact: false })).toBeVisible();
  await second.reload();
  await amount(second, "Мука", "В резерве заказа", "1000г");
  await amount(second, "Мука", "Докупить", "600г");
  await shot("materials-released", second);
  await second.getByRole("button", { name: "Начать работу", exact: true }).tap();
  await amount(second, "Мука", "К началу работы", "1000г");
  await second.getByText("Списать по рецепту", { exact: true }).tap();
  const flour = second.getByRole("group", { name: "Мука · г", exact: true });
  const box = second.getByRole("group", { name: "Коробка 20 × 20 · шт.", exact: true });
  const post = second.getByRole("button", { name: "Записать фактический расход" });
  await post.tap();
  await expect(second.getByRole("alert").filter({ hasText: "Запаса не хватает" })).toBeVisible();
  await flour.getByLabel("На изделие").fill("900");
  await flour.getByLabel("Потери").fill("20");
  await box.getByLabel("На изделие").fill("1");
  await expect(flour.getByText("Всего к списанию 920 г")).toBeVisible();
  await expect(second.getByRole("alert").filter({ hasText: "Запаса не хватает" })).toHaveCount(0);
  await shot("materials-use", second);
  loseReply();
  await post.tap();
  await expect(second.getByRole("alert").filter({ hasText: "Ответ не получен" })).toBeVisible();
  await post.tap();
  await expect(second.getByRole("heading", { name: "Фактический расход записан" })).toBeVisible();
  await second.reload();
  await expect(second.getByText("На изделие 900 г · потери 20 г")).toBeVisible();
  const shelf = () =>
    rows("select quantity100 from public.purchase_stock() where name='Мука'", owner);
  assert.deepEqual(await shelf(), [{ quantity100: "8000" }]);
  await cancel(second);
  await expect(second.getByText("На изделие 900 г · потери 20 г")).toBeVisible();
  assert.deepEqual(await shelf(), [{ quantity100: "8000" }]);
  await amount(second, "Мука", "К началу работы", "1000г");
  await shot("materials-after-production", second);
  const stranger = await otherContext.request.get(
    app + `/seller/cabinet?tab=orders&order=${ids[0]}`
  );
  assert.ok(!(await stranger.text()).includes("Коробка 20 × 20"));
  await tabs[1].close();
  console.log(
    `Order ingredients, packaging, shortage, concurrent confirmations and cancellation before/after production passed at ${width}px`
  );
}
