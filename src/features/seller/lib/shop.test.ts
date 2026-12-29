import { describe, expect, it } from "vitest";
import {
  calculateShopTotal,
  earliestShopDay,
  optionSchema,
  checkoutSchema,
  reviewCount,
} from "./shop";

describe("shop checkout", () => {
  it("includes delivery exactly once and removes it for pickup", () => {
    expect(calculateShopTotal(420000, "delivery", 45000)).toBe(465000);
    expect(calculateShopTotal(420000, "pickup", 45000)).toBe(420000);
    expect(() => calculateShopTotal(420000, "delivery", null)).toThrow();
  });
  it("rejects unsafe and negative money instead of rounding it", () => {
    for (const price of [-1, 0, 1.5, Number.MAX_SAFE_INTEGER])
      expect(() => calculateShopTotal(price, "pickup", 0)).toThrow();
  });
  it("uses city-local calendar days including partial lead time days", () => {
    expect(earliestShopDay("2027-01-30", 25)).toBe("2027-02-01");
    expect(earliestShopDay("2027-01-30", 0)).toBe("2027-01-30");
  });
  it("keeps unknown nutrition unknown and requires every known macro", () => {
    const base = {
      filling: "Вишня",
      weight: 1000,
      portions: 8,
      price: 220000,
      composition: "Мука, мёд",
      allergens: "Глютен",
      nutrition: null,
    };
    expect(optionSchema.parse(base).nutrition).toBeNull();
    expect(optionSchema.safeParse({ ...base, nutrition: { kcal: 318 } }).success).toBe(false);
    expect(optionSchema.safeParse({ ...base, price: 0 }).success).toBe(false);
  });
  it("accepts a small pastry variant without allowing zero or fractional weight", () => {
    const pastry = {
      filling: "Ванильный",
      weight: 25,
      portions: 1,
      price: 18000,
      composition: "Миндаль, сахар, сливки",
      allergens: "Орехи, молоко",
      nutrition: null,
    };
    expect(optionSchema.safeParse(pastry).success).toBe(true);
    for (const weight of [0, -1, 0.5]) {
      expect(optionSchema.safeParse({ ...pastry, weight }).success).toBe(false);
    }
  });
  it("requires delivery address, current versions and explicit phone sharing", () => {
    const base = {
      option: "40000000-0000-4000-8000-000000000001",
      optionVersion: 1,
      settingsVersion: 1,
      date: "2027-02-01",
      method: "delivery",
      address: "",
      share: "on",
    };
    expect(checkoutSchema.safeParse(base).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, address: "ул. Ленина, 10, кв. 5" }).success).toBe(
      true
    );
    expect(checkoutSchema.safeParse({ ...base, method: "pickup", share: "" }).success).toBe(false);
  });
});

it("склоняет число отзывов", () => {
  expect([1, 2, 5, 11, 21].map(reviewCount)).toEqual([
    "1 отзыв",
    "2 отзыва",
    "5 отзывов",
    "11 отзывов",
    "21 отзыв",
  ]);
});
