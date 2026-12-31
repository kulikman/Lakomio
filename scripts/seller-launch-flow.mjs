import { expect } from "@playwright/test";
import assert from "node:assert/strict";
import sharp from "sharp";

export async function checkSellerLaunch({
  context,
  ownerContext,
  buyerContext,
  app,
  shot,
  day,
  width,
}) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const goStart = () => page.goto(app + "/seller/cabinet?tab=start");
  await page.goto(app + "/seller/cabinet");
  await expect(page.getByRole("heading", { name: "Витрина и первый заказ" })).toBeVisible();
  await shot("launch-empty", page);
  await page.getByRole("link", { name: "Заполнить описание" }).tap();
  await page
    .getByLabel("О себе", { exact: true })
    .fill("Торты на заказ в Волгограде, готовлю небольшими партиями.");
  await page.getByRole("button", { name: "Сохранить", exact: true }).tap();
  await expect(page.getByRole("status")).toContainText("Сохранено");
  await goStart();
  await expect(page.getByText("Описание добавлено.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Добавить или опубликовать десерт" }).tap();
  await page.getByLabel("Название", { exact: true }).fill("Медовик для первого заказа");
  await page
    .getByLabel("Описание", { exact: true })
    .fill("Медовые коржи со сметанным кремом, оформление по договорённости.");
  await page.getByLabel("Цена, ₽", { exact: true }).fill("2500");
  await page.getByRole("button", { name: "Создать черновик" }).tap();
  const item = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Медовик для первого заказа" }) });
  await expect(item).toBeVisible();
  await expect(item.getByRole("button", { name: "Опубликовать", exact: true })).toBeDisabled();
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#9b6951" } })
    .png()
    .toBuffer();
  await item
    .getByLabel("Фото изделия", { exact: false })
    .setInputFiles({ name: "dessert.png", mimeType: "image/png", buffer: png });
  await item.getByRole("button", { name: "Загрузить фото" }).tap();
  await expect(item.getByRole("img")).toBeVisible();
  await item.getByRole("button", { name: "Опубликовать", exact: true }).tap();
  await expect(item.getByText("На витрине", { exact: true })).toBeVisible();
  await goStart();
  await expect(page.getByText("Есть опубликованный десерт.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Настроить календарь", exact: true }).tap();
  await page.getByText("Настроить расписание", { exact: true }).tap();
  await page.getByLabel("Обычно заказов в день", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Сохранить расписание" }).tap();
  await expect(page.locator("form fieldset[disabled]")).toHaveCount(0);
  await goStart();
  await expect(page.getByText("Расписание сохранено.", { exact: false })).toBeVisible();
  const secondDevice = await context.browser().newContext({
    storageState: await context.storageState(),
    viewport: { width, height: 812 },
    isMobile: true,
    hasTouch: true,
    timezoneId: "Asia/Tokyo",
  });
  const again = await secondDevice.newPage();
  await again.goto(app + "/seller/cabinet?tab=start");
  await expect(again.getByText("Есть опубликованный десерт.", { exact: false })).toBeVisible();
  await expect(again.getByText("Расписание сохранено.", { exact: false })).toBeVisible();
  await secondDevice.close();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (payload) => {
        window.launchShared = payload;
      },
    });
  });
  await page.getByRole("button", { name: "Поделиться витриной" }).tap();
  assert.deepEqual(await page.evaluate(() => window.launchShared), {
    title: "Другой мастер",
    url: app + "/catalog/manual-other",
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        throw new DOMException("cancelled", "AbortError");
      },
    });
  });
  await page.getByRole("button", { name: "Поделиться витриной" }).tap();
  await expect(page.getByRole("heading", { name: "Витрина и первый заказ" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Скопировать ссылку", exact: true })).toBeVisible();
  await expect(page.getByLabel("Ссылка для ручного копирования")).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.launchCopied = text;
        },
      },
    });
  });
  await page.getByRole("button", { name: "Поделиться витриной" }).tap();
  await expect(page.getByRole("status")).toContainText("Ссылка скопирована");
  assert.equal(await page.evaluate(() => window.launchCopied), app + "/catalog/manual-other");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("unavailable");
        },
      },
    });
  });
  await page.getByRole("button", { name: "Скопировано" }).tap();
  await expect(page.getByLabel("Ссылка для ручного копирования")).toHaveValue(
    app + "/catalog/manual-other"
  );
  await page.waitForTimeout(2700);
  await expect(page.getByLabel("Ссылка для ручного копирования")).toHaveValue(
    app + "/catalog/manual-other"
  );
  await shot("launch-ready", page);
  await page.getByRole("link", { name: "Посмотреть глазами покупателя" }).tap();
  await expect(page.getByRole("heading", { name: "Другой мастер", exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Медовик для первого заказа", exact: true })
  ).toBeVisible();
  const buyer = await buyerContext.newPage();
  buyer.on("pageerror", (error) => errors.push(error.message));
  await buyer.goto(app + "/catalog/manual-other");
  await buyer.getByLabel("Какой десерт вы хотите?").fill("Первый запрос покупателя " + width);
  await buyer.getByLabel("К какой дате", { exact: true }).fill(day);
  await buyer.getByLabel("Сколько порций", { exact: true }).fill("6");
  await buyer.getByRole("checkbox").check();
  await buyer.getByRole("button", { name: "Отправить запрос", exact: true }).tap();
  await expect(buyer.getByRole("status")).toContainText("Запрос отправлен");
  await buyer.close();
  await goStart();
  await expect(page.getByText("Первый запрос покупателя " + width, { exact: true })).toBeVisible();
  await shot("launch-client-request", page);
  await page.getByRole("link", { name: "Продолжить заказ" }).tap();
  await page.getByRole("button", { name: "Отклонить запрос", exact: true }).tap();
  const decline = page.getByRole("dialog", { name: "Отклонить запрос", exact: true });
  await decline.getByLabel("Причина", { exact: true }).fill("Клиент перенёс праздник");
  await decline.getByRole("button", { name: "Отклонить запрос", exact: true }).tap();
  await expect(decline).toBeHidden();
  await goStart();
  await expect(
    page.getByRole("heading", { name: "Получите первый запрос", exact: true })
  ).toBeVisible();
  await page.getByText("Добавить ручной заказ", { exact: true }).tap();
  await page.getByLabel("Имя клиента", { exact: true }).fill("Первый клиент " + width);
  await page.getByLabel("Откуда заказ").selectOption("phone");
  await page.getByLabel("Что приготовить и условия").fill("Первый медовик на двоих");
  await page.getByLabel("Дата выдачи", { exact: true }).fill(day);
  await page.getByLabel("Цена, ₽ (или уточнить)", { exact: true }).fill("2500");
  await page.getByRole("button", { name: "Записать заказ", exact: true }).tap();
  await expect(page.locator("form fieldset[disabled]")).toHaveCount(0);
  await shot("launch-manual-recorded", page);
  const alerts = await page.getByRole("alert").filter({ hasText: /\S/ }).allTextContents();
  assert.deepEqual(alerts, [], "manual order validation");

  await expect(page.getByText("Первый медовик на двоих", { exact: true })).toBeVisible();
  await goStart();
  await expect(
    page.getByText("Согласуйте с клиентом цену и условия", { exact: false })
  ).toBeVisible();
  await page.getByRole("link", { name: "Продолжить заказ" }).tap();
  await page.getByRole("button", { name: "Подтвердить заказ", exact: true }).tap();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Подтвердить заказ", exact: true })
    .tap();
  await expect(page.getByRole("dialog")).toBeHidden();
  await goStart();
  await expect(
    page.getByText("В согласованный день отметьте начало приготовления.", { exact: false })
  ).toBeVisible();
  await shot("launch-first-order", page);
  await page.getByRole("link", { name: "Продолжить заказ" }).tap();
  for (const name of ["Начать работу", "Готов к выдаче", "Отметить выдачу"])
    await page.getByRole("button", { name, exact: true }).tap();
  await goStart();
  await expect(
    page.getByRole("heading", { name: "Первый заказ выдан", exact: true })
  ).toBeVisible();
  await shot("launch-issued", page);
  await page.goto(app + "/seller/cabinet");
  await expect(page.getByRole("heading", { name: "Запросы и заказы", exact: true })).toBeVisible();
  const incoming = await ownerContext.newPage();
  await incoming.goto(app + "/seller/cabinet?tab=start");
  await expect(
    incoming.getByText("Свяжитесь с клиентом, уточните десерт, дату и пожелания.", { exact: false })
  ).toBeVisible();
  await expect(incoming.getByText("Первый медовик на двоих", { exact: true })).toHaveCount(0);
  await expect(incoming.getByText("Есть опубликованный десерт.", { exact: false })).toHaveCount(0);
  await incoming.getByRole("link", { name: "Продолжить заказ" }).tap();
  await expect(incoming.getByText("Запрос с витрины", { exact: true })).toBeVisible();
  await incoming.close();
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    "Storefront launch, photo publication, schedule, sharing and first manual handover passed at " +
      width +
      "px"
  );
}
