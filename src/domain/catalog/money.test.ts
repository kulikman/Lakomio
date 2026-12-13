import { describe, expect, it } from "vitest";

import { formatKopecks, isSafeAmount } from "./money";

describe("formatKopecks", () => {
  it("делит копейки и добавляет знак валюты", () => {
    expect(formatKopecks({ amountKopecks: 120000, currency: "RUB" })).toBe("1 200 ₽");
    expect(formatKopecks({ amountKopecks: 120050, currency: "RUB" })).toBe("1 200,50 ₽");
    expect(formatKopecks({ amountKopecks: 99, currency: "RUB" })).toBe("0,99 ₽");
  });

  it("отказывается от отрицательных и дробных копеек", () => {
    expect(() => formatKopecks({ amountKopecks: -1, currency: "RUB" })).toThrow();
    expect(() => formatKopecks({ amountKopecks: 1.5, currency: "RUB" })).toThrow();
  });
});

describe("isSafeAmount", () => {
  it("отбрасывает значения за пределами безопасного целого", () => {
    expect(isSafeAmount(Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(isSafeAmount(Number.MAX_SAFE_INTEGER + 2)).toBe(false);
    expect(isSafeAmount(Number.NaN)).toBe(false);
  });
});
