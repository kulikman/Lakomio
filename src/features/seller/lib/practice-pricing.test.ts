import { describe, expect, it } from "vitest";
import {
  costForWeight,
  discountedPrice,
  hundredths,
  maximumDiscount,
  minimumPrice,
  paymentBalance,
} from "./practice-pricing";

describe("first order practice", () => {
  it("balances top-ups, returned deposits and reduced orders", () => {
    expect(paymentBalance(300000, 100000, 0)).toEqual({
      received: 100000,
      toPay: 200000,
      toReturn: 0,
    });
    expect(paymentBalance(250000, 100000, 0)).toEqual({
      received: 100000,
      toPay: 150000,
      toReturn: 0,
    });
    expect(paymentBalance(270000, 100000, 30000)).toEqual({
      received: 70000,
      toPay: 200000,
      toReturn: 0,
    });
    expect(paymentBalance(80000, 100000, 0)).toEqual({
      received: 100000,
      toPay: 0,
      toReturn: 20000,
    });
    expect(paymentBalance(80000, 100000, 20000)).toEqual({
      received: 80000,
      toPay: 0,
      toReturn: 0,
    });
    expect(paymentBalance(300000, 100000, 100001)).toBeNull();
    expect(paymentBalance(300000, -1, 0)).toBeNull();
  });
  it("allocates the saved batch to the actual product weight", () => {
    expect(costForWeight(3201, "250", "125")).toBe(1601);
    expect(costForWeight(3201, "250", "")).toBeNull();
    expect(costForWeight(null, "250", "125")).toBeNull();
    expect(costForWeight(0, "250", "125")).toBe(0);
    expect(costForWeight(3201, "0", "125")).toBeNull();
  });
  it("rounds the discounted total once and accepts decimal commas", () => {
    expect(discountedPrice(300000, hundredths("10"), 250000)).toBe(270000);
    expect(discountedPrice(101, hundredths("12,5"), 88)).toBe(88);
    expect(discountedPrice(101, 10000, 0)).toBe(0);
    expect(discountedPrice(101, 10001, 0)).toBeNull();
    expect(discountedPrice(101, hundredths("-1"), 0)).toBeNull();
    expect(discountedPrice(101, hundredths(""), 0)).toBeNull();
  });
  it("only quotes prices that cover cost, labour and rounded tax", () => {
    expect(discountedPrice(300000, 1667, 250000)).toBeNull();
    expect(discountedPrice(300000, 1666, 250000)).toBe(250020);
    expect(discountedPrice(250000, 1, 250000)).toBeNull();
    expect(discountedPrice(249999, 0, 250000)).toBeNull();
    expect(discountedPrice(101, 10, NaN)).toBeNull();
    expect(maximumDiscount(300000, 250000)).toBe(1666);
    expect(maximumDiscount(2500, 2000)).toBe(2002);
    expect(discountedPrice(2500, 2002, 2000)).toBe(2000);
    expect(discountedPrice(2500, 2003, 2000)).toBeNull();
  });
  it("finds the lowest covering price to the kopeck at each NPD rate", () => {
    expect(minimumPrice(240000, 4)).toBe(250000);
    expect(minimumPrice(240000, 6)).toBe(255319);
    for (const rate of [4, 6]) {
      for (let costs = 0; costs <= 150; costs++) {
        const price = minimumPrice(costs, rate);
        expect(price - Math.round((price * rate) / 100)).toBeGreaterThanOrEqual(costs);
        if (price > 0)
          expect(price - 1 - Math.round(((price - 1) * rate) / 100)).toBeLessThan(costs);
      }
    }
  });
});
