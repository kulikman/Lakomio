import { describe, expect, it } from "vitest";

import {
  cleanSearch,
  formatDateRu,
  maskPhone,
  moscowDayRange,
  parseAdminPage,
  safeExternalUrl,
  shortId,
} from "./presentation";

describe("admin presentation helpers", () => {
  it("использует только целый номер из первого значения page", () => {
    expect(parseAdminPage(["2x", "4"])).toBe(1);
    expect(parseAdminPage(["003", "9"])).toBe(3);
  });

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

  it("пропускает только http(s)-ссылки для аватара", () => {
    expect(safeExternalUrl("https://example.ru/avatar.webp")).toBe(
      "https://example.ru/avatar.webp"
    );
    expect(safeExternalUrl("http://example.ru/a.png")).toBe("http://example.ru/a.png");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:image/png;base64,abc")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });

  it("строит московские сутки для фильтров по дате", () => {
    expect(moscowDayRange("2026-12-25")).toEqual({
      start: "2026-12-24T21:00:00.000Z",
      end: "2026-12-25T21:00:00.000Z",
    });
    expect(moscowDayRange("bad")).toBeNull();
  });

  it.each(["0000-01-01", "2026-02-31", "2025-02-29", "1900-02-29", "2026-04-31", "2026-13-01"])(
    "отклоняет несуществующую дату %s",
    (date) => expect(moscowDayRange(date)).toBeNull()
  );

  it.each([
    ["2000-02-29", "2000-02-28"],
    ["2027-01-01", "2026-12-31"],
  ])("возвращает обе границы московского дня %s", (date, utcStartDate) => {
    expect(moscowDayRange(date)).toEqual({
      start: utcStartDate + "T21:00:00.000Z",
      end: date + "T21:00:00.000Z",
    });
  });
});
