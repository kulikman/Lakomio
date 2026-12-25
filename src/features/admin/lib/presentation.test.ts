import { describe, expect, it } from "vitest";

import { cleanSearch, formatDateRu, maskPhone, parseAdminPage, shortId } from "./presentation";

describe("admin presentation helpers", () => {
  it("маскирует телефон", () => {
    expect(maskPhone("+79991234567")).toBe("+7 ••• ••• 45 67");
    expect(maskPhone(null)).toBe("—");
    expect(maskPhone("bad")).toBe("—");
  });

  it("чистит поисковую строку от фильтров PostgREST", () => {
    expect(cleanSearch("  anna, (test)%  ")).toBe("anna test");
    expect(cleanSearch(undefined)).toBe("");
  });

  it("нормализует страницу и форматирует даты/id", () => {
    expect(parseAdminPage("3")).toBe(3);
    expect(parseAdminPage("0")).toBe(1);
    expect(parseAdminPage("999999")).toBe(10000);
    expect(formatDateRu("2026-12-31")).toBe("31.12.2026");
    expect(shortId("11111111-1111-4111-8111-111111111111")).toBe("11111111");
  });
});
