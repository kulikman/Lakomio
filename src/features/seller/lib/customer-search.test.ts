import { describe, expect, it } from "vitest";
import { customerFilters, customerSearch } from "./customer-search";

describe("поиск своей клиентской базы", () => {
  it("проверяет группу и период, сохраняет буквальный запрос", () => {
    expect(customerFilters({ q: "  Ольга (торты)  " })).toEqual({
      q: "Ольга (торты)",
      segment: "all",
      days: 90,
    });
    expect(customerFilters({ segment: "repeat", days: "30" })).toEqual({
      q: "",
      segment: "repeat",
      days: 30,
    });
    for (const bad of [
      { days: "0" },
      { days: "366" },
      { days: "2x" },
      { segment: "other" },
      { q: ["Мария"] },
      { q: "x".repeat(101) },
      { q: "a\0b" },
    ])
      expect(customerFilters(bad)).toBeNull();
  });
  it("ищет имя и контакт буквально, включая запятые, скобки и шаблонные символы", () => {
    const result = customerSearch('Анна (VIP), "a.*" 100%_');
    const parts = [...result.matchAll(/(name|contact|phone)\.imatch\.("(?:[^"\\]|\\.)*")/g)];
    expect(parts.map((p) => p[1])).toEqual(["name", "contact"]);
    const pattern = new RegExp(JSON.parse(parts[0]![2]!));
    expect(pattern.test('АННА (vip), "A.*" 100%_')).toBe(true);
    expect(pattern.test('Анна (VIP), "ab" 100%_')).toBe(false);
    expect(pattern.test('Анна VIP, "a.*" 100%_')).toBe(false);
    expect(customerSearch("")).toBe("");
  });
  it("сопоставляет форматированный телефон и российский префикс 8", () => {
    expect(customerSearch("8 (999) 123-45-67")).toContain('phone.imatch."79991234567"');
    expect(customerSearch("+7 999 123")).toContain('phone.imatch."7999123"');
    expect(customerSearch("+8 501 234 56 78")).toContain('phone.imatch."85012345678"');
    expect(customerSearch("заказ 17")).not.toContain("phone.imatch");
  });
});
