import { describe, expect, it } from "vitest";

import { sellerApplicationSchema } from "./schema";

const valid = {
  tax_status: "none",
  display_name: "Торты Анны",
  slug: "torty-anny",
  about: "Домашние торты на заказ, работаю одна, без глютена.",
  city_id: "6c9282d9-2cf1-4c64-ac9c-6be7e8e9417a",
};

describe("sellerApplicationSchema", () => {
  it("требует явного выбора налогового статуса", () => {
    for (const tax_status of [undefined, "", "verified"]) {
      expect(sellerApplicationSchema.safeParse({ ...valid, tax_status }).success).toBe(false);
    }
    for (const tax_status of ["none", "npd", "ip_npd", "ip_other", "ip_unknown", "other"]) {
      expect(sellerApplicationSchema.parse({ ...valid, tax_status })).toHaveProperty(
        "tax_status",
        tax_status
      );
    }
  });

  it("принимает корректную заявку", () => {
    expect(sellerApplicationSchema.safeParse(valid).success).toBe(true);
  });

  it("приводит slug к нижнему регистру и убирает пробелы по краям", () => {
    const parsed = sellerApplicationSchema.parse({
      ...valid,
      display_name: "  Торты Анны  ",
      slug: "  Torty-Any  ",
    });

    expect(parsed.display_name).toBe("Торты Анны");
    expect(parsed.slug).toBe("torty-any");
  });

  it("отклоняет слишком короткое название", () => {
    expect(sellerApplicationSchema.safeParse({ ...valid, display_name: "Я" }).success).toBe(false);
  });

  it("отклоняет slug с кириллицей и пробелами", () => {
    expect(sellerApplicationSchema.safeParse({ ...valid, slug: "торты анны" }).success).toBe(false);
  });

  it("отклоняет слишком длинное описание", () => {
    expect(sellerApplicationSchema.safeParse({ ...valid, about: "а".repeat(2001) }).success).toBe(
      false
    );
  });

  it("отклоняет невалидный идентификатор города", () => {
    expect(sellerApplicationSchema.safeParse({ ...valid, city_id: "volgograd" }).success).toBe(
      false
    );
  });

  it("считает пустое описание отсутствующим", () => {
    expect(sellerApplicationSchema.parse({ ...valid, about: "  " }).about).toBeUndefined();
  });
});

describe("individual requests", () => {
  it("rejects past dates, blank briefs, and invalid quantities", async () => {
    const { requestSchema } = await import("./schema");
    const sample = {
      brief: "  Торт с вишней  ",
      eventDate: "2027-01-02",
      portions: "12",
      budget: "3450",
    };
    const schema = requestSchema("2026-12-20");
    expect(schema.parse(sample)).toEqual({
      brief: "Торт с вишней",
      eventDate: "2027-01-02",
      portions: 12,
      budget: 3450,
    });
    for (const change of [
      { eventDate: "2026-12-19" },
      { eventDate: "2027-02-29" },
      { brief: "   " },
      { portions: "0" },
      { budget: "-10" },
    ]) {
      expect(schema.safeParse({ ...sample, ...change }).success).toBe(false);
    }
    expect(schema.parse({ ...sample, budget: "" }).budget).toBeNull();
  });
});
