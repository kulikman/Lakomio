import { describe, expect, it } from "vitest";

import { parsePageParam } from "./pagination";

describe("parsePageParam", () => {
  it("принимает положительное целое", () => {
    expect(parsePageParam("3")).toBe(3);
  });

  it("возвращает первую страницу на мусор", () => {
    for (const value of ["abc", "-3", "0", "1.5", "2.5", "2x", "3e2", " 3", "+3", "", undefined]) {
      expect(parsePageParam(value)).toBe(1);
    }
  });

  it("берёт первое значение, если параметр повторён", () => {
    expect(parsePageParam(["2", "9"])).toBe(2);
  });

  it("не даёт уйти в бесконечность", () => {
    expect(parsePageParam("999999")).toBe(10_000);
    expect(parsePageParam("9".repeat(400))).toBe(10_000);
  });
});
