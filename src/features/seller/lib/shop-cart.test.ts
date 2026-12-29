import { describe, expect, it } from "vitest";
import { cartDateLabel, cartSelectionsSchema, cartSubtotal, ingredientList } from "./shop-cart";
const id = "40000000-0000-4000-8000-000000000001";
describe("shop cart", () => {
  it("multiplies quantities before adding different pastries", () => {
    expect(
      cartSubtotal([
        { option: { price: 69000 }, quantity: 2 },
        { option: { price: 22000 }, quantity: 3 },
      ])
    ).toBe(204000);
  });
  it("rejects unsafe quantities and overflow", () => {
    for (const quantity of [0, -1, 1.5, 100])
      expect(() => cartSubtotal([{ option: { price: 1 }, quantity }])).toThrow();
    expect(() => cartSubtotal([{ option: { price: 1000000000 }, quantity: 2 }])).toThrow();
    expect(
      cartSelectionsSchema.safeParse([
        { option: id, version: 1, quantity: 1 },
        { option: id, version: 1, quantity: 1 },
      ]).success
    ).toBe(false);
  });
  it("computes the actual weekday, including year boundaries", () => {
    expect(cartDateLabel("2027-01-03")).toContain("воскресенье");
    expect(cartDateLabel("2027-01-03")).toBe("3 января, воскресенье");
    expect(cartDateLabel("2027-01-04")).toContain("понедельник");
  });
  it("keeps commas inside an ingredient's parentheses", () => {
    expect(ingredientList("Мука, шоколад (какао, сахар); молоко")).toEqual([
      "Мука",
      "шоколад (какао, сахар)",
      "молоко",
    ]);
  });
});
