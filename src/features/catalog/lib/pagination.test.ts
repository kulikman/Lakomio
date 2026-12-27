import { describe, expect, it } from "vitest";

import { parsePageParam } from "./pagination";

describe("parsePageParam", () => {
  it("использует только целый номер из первого значения page", () => {
    for (const raw of ["2x", "2.5", "3e2", " 3", "+3", "-3", "0", ""]) {
      expect(parsePageParam([raw, "4"])).toBe(1);
    }
    expect(parsePageParam(["003", "9"])).toBe(3);
    expect(parsePageParam("9".repeat(400))).toBe(10_000);
  });

  it("принимает положительное целое", () => {
    expect(parsePageParam("3")).toBe(3);
  });

  it("возвращает первую страницу на мусор", () => {
    for (const value of ["abc", "-3", "0", "1.5", "", undefined]) {
      expect(parsePageParam(value)).toBe(1);
    }
  });

  it("берёт первое значение, если параметр повторён", () => {
    expect(parsePageParam(["2", "9"])).toBe(2);
  });

  it("не даёт уйти в бесконечность", () => {
    expect(parsePageParam("999999")).toBe(10_000);
  });
});
