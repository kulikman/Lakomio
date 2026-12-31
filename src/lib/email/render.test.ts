import { describe, expect, it } from "vitest";

import { emailTemplates, type EmailTemplateId } from "./templates.generated";
import { renderEmail } from "./render";

const VALUES: Record<string, string> = {
  name_phrase: ", Анна",
  city: "Волгоград",
  seller_name: "Мастерская десертов",
  seller_slug: "sample",
  site_url: "https://lakomio.ru",
  catalog_url: "https://lakomio.ru/catalog",
  seller_url: "https://lakomio.ru/catalog/sample",
  cabinet_url: "https://lakomio.ru/seller/cabinet?tab=orders",
  request_url: "https://lakomio.ru/account/requests/00000000-0000-4000-8000-000000000001",
  account_settings_url: "https://lakomio.ru/account/settings",
  personal_data_url: "https://lakomio.ru/legal/personal-data",
  consents_url: "https://lakomio.ru/account/consents",
  support_url: "https://lakomio.ru/support",
  support_contact: "support@lakomio.example",
  event_date: "24.12.2026",
  portions: "12",
  budget: "6 000 ₽",
  brief: "Торт на день рождения, без орехов.",
  phone_masked: "+7 900 •••-••-12",
  price: "5 500 ₽",
  terms: "Выдача 24 декабря с 12:00 до 15:00.",
  reason: "Дата уже занята другим заказом.",
  moderator_comment: "Добавьте описание витрины.",
  code: "482913",
  ttl_minutes: "10",
  date: "29.12.2026",
  platform: "Chrome, macOS",
  changes_summary: "Уточнили сроки хранения обращений.",
  ticket_id: "SUP-1042",
  support_reply: "Мы вернули доступ к кабинету.",
  processing_days: "10",
  reason_subscription: "зарегистрировались в Lakomio",
};

const IDS = Object.keys(emailTemplates) as EmailTemplateId[];

describe("renderEmail()", () => {
  it("contains all 22 templates with subject and html", () => {
    expect(IDS.sort()).toEqual(
      [
        "A1",
        "A2",
        "A3",
        "A4",
        "B1",
        "B2",
        "B3",
        "B4",
        "B5",
        "B6",
        "B7",
        "B8",
        "B9",
        "C1",
        "C2",
        "C3",
        "C4",
        "C5",
        "C6",
        "D1",
        "D2",
        "D3",
      ].sort()
    );
    for (const id of IDS) {
      const rendered = renderEmail(id, VALUES);
      expect(rendered.subject.length).toBeGreaterThan(0);
      expect(rendered.html).toContain("Lakomio");
      expect(rendered.html).not.toMatch(/\{\{[a-z_]+\}\}/);
      expect(rendered.html).not.toMatch(/<!-- (?:if:|\/if:)/);
    }
  });

  it("escapes user values in html and subject", () => {
    const rendered = renderEmail("B3", {
      ...VALUES,
      seller_name: "<script>alert(1)</script>",
      terms: "<b>x</b>",
      price: "<img src=x onerror=alert(1)>",
      name_phrase: ", <Анна>",
    });
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).not.toContain("<b>x</b>");
    expect(rendered.html).not.toContain("<img");
    expect(rendered.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

    const withSubjectValue = renderEmail("B1", {
      ...VALUES,
      seller_name: "<script>alert(1)</script>",
    });
    expect(withSubjectValue.subject).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("strips line breaks and escapes subject", () => {
    const rendered = renderEmail("B1", {
      ...VALUES,
      seller_name: "Мастер\r\n<script>",
    });
    expect(rendered.subject).toContain("Мастер &lt;script&gt;");
    expect(rendered.subject).not.toMatch(/[\r\n]/);
  });

  it("removes the budget row when budget is empty", () => {
    for (const id of ["B1", "C6"] as const) {
      const without = renderEmail(id, { ...VALUES, budget: "" });
      expect(without.html).not.toContain("Бюджет");
      expect(without.html).not.toContain(VALUES.budget);
      expect(without.html).toContain("Порций");
    }
  });

  it("keeps the budget row when budget has a value", () => {
    for (const id of ["B1", "C6"] as const) {
      const withBudget = renderEmail(id, VALUES);
      expect(withBudget.html).toContain("Бюджет");
      expect(withBudget.html).toContain("6 000 ₽");
    }
  });

  it("rejects dangerous or foreign urls", () => {
    for (const value of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://evil.example/account/requests/1",
      "http://lakomio.ru/account/requests/1",
      "//evil.example/account/requests/1",
    ]) {
      expect(() => renderEmail("B3", { ...VALUES, request_url: value })).toThrow();
    }
  });

  it("accepts configured local origin in tests and dev", () => {
    const rendered = renderEmail(
      "B3",
      { ...VALUES, request_url: "http://localhost:3000/account/requests/1" },
      { allowedOrigins: ["http://localhost:3000", "https://lakomio.ru"] }
    );
    expect(rendered.html).toContain("http://localhost:3000/account/requests/1");
  });

  it("throws on a missing placeholder value", () => {
    expect(() => renderEmail("B3", { ...VALUES, price: undefined })).toThrow(/price/);
    expect(() => renderEmail("A2", { ...VALUES, code: undefined })).toThrow(/code/);
  });

  it("renders the login code without empty blocks", () => {
    const rendered = renderEmail("A2", VALUES);
    expect(rendered.html).toContain("482913");
    expect(rendered.html).toContain("10 минут");
    expect(rendered.html).not.toContain("{{");
  });
});
