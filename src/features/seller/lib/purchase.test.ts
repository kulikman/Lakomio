import { describe, expect, it } from "vitest";
import { purchaseQuote, purchaseSchema } from "./purchase";

describe("закупка на склад", () => {
  it("переводит пачки по 180 г в остаток и цену за килограмм", () => {
    expect(purchaseQuote("2", "180", "g", "440")).toEqual({
      quantity100: 36000,
      unit: "g",
      price: 122222,
    });
    expect(purchaseQuote("2", "0,18", "kg", "440")).toEqual({
      quantity100: 36000,
      unit: "g",
      price: 122222,
    });
  });
  it("учитывает коробки поштучно и жидкости по объёму", () => {
    expect(purchaseQuote("2", "25", "pc", "1250")).toEqual({
      quantity100: 5000,
      unit: "pc",
      price: 2500,
    });
    expect(purchaseQuote("2", "0.25", "l", "100")).toEqual({
      quantity100: 50000,
      unit: "ml",
      price: 20000,
    });
  });
  it("отклоняет дробные штуки, неверные суммы и несуществующие единицы", () => {
    for (const args of [
      ["1", "1,5", "pc", "20"],
      ["1.5", "50", "g", "20"],
      ["1", "0", "g", "1"],
      ["1", "2", "g", "0.001"],
      ["1", "1", "xxx", "10"],
    ]) {
      expect(purchaseQuote(args[0]!, args[1]!, args[2]!, args[3]!)).toBeNull();
    }
  });
  it("требует причину исправления и подтверждение нулевой цены", () => {
    const initial = {
      kind: "packaging",
      name: "Коробки",
      unit: "pc",
      packs: "1",
      size: "50",
      total: "0",
      date: "2026-12-01",
      supplier: "",
      reason: "",
      version: "0",
      submission: "12345678-0000-4000-8000-000000000001",
    };
    expect(purchaseSchema.safeParse(initial).success).toBe(false);
    expect(purchaseSchema.safeParse({ ...initial, free: "on" }).success).toBe(true);
    expect(
      purchaseSchema.safeParse({
        ...initial,
        free: "on",
        version: "1",
        receipt: initial.submission,
      }).success
    ).toBe(false);
  });
});
