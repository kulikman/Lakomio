import { describe, expect, it } from "vitest";

import {
  BUYER_PAGE_SIZE,
  filterStages,
  formatDateRu,
  formatDateTimeMoscow,
  maskPhone,
  notificationTarget,
  parseBuyerPage,
  parseInquiryFilter,
} from "./presentation";

describe("buyer cabinet presentation helpers", () => {
  it("использует только целый номер из первого значения page", () => {
    expect(parseBuyerPage(["2x", "4"])).toBe(1);
    expect(parseBuyerPage(["003", "9"])).toBe(3);
  });

  it("нормализует фильтр запросов и отдаёт безопасный default", () => {
    expect(parseInquiryFilter("completed")).toBe("completed");
    expect(parseInquiryFilter(["closed", "all"])).toBe("closed");
    expect(parseInquiryFilter("active")).toBe("active");
    expect(parseInquiryFilter("unknown")).toBe("active");
    expect(parseInquiryFilter(undefined)).toBe("active");
  });

  it("раскладывает стадии по вкладкам", () => {
    expect(filterStages("active")).toEqual([
      "request_submitted",
      "clarification",
      "quoted",
      "confirmed",
      "in_production",
      "ready",
    ]);
    expect(filterStages("completed")).toEqual(["completed"]);
    expect(filterStages("closed")).toEqual(["declined", "cancelled"]);
    expect(filterStages("all")).toBeNull();
  });

  it("нормализует страницу пагинации", () => {
    expect(BUYER_PAGE_SIZE).toBe(20);
    expect(parseBuyerPage(undefined)).toBe(1);
    expect(parseBuyerPage("2")).toBe(2);
    expect(parseBuyerPage("0")).toBe(1);
    expect(parseBuyerPage("-1")).toBe(1);
    expect(parseBuyerPage("abc")).toBe(1);
    expect(parseBuyerPage("999999")).toBe(10000);
  });

  it("маскирует телефон и не показывает полный номер", () => {
    expect(maskPhone("+79991234567")).toBe("+7 ••• ••• 45 67");
    expect(maskPhone("+19991234567")).toBe("+1 ••• ••• 45 67");
    expect(maskPhone(null)).toBe("—");
    expect(maskPhone("bad")).toBe("—");
  });

  it("пропускает только безопасные адреса уведомлений", () => {
    expect(notificationTarget("/account/requests/00000000-0000-4000-8000-000000000001")).toBe(
      "/account/requests/00000000-0000-4000-8000-000000000001"
    );
    expect(notificationTarget("/seller/cabinet?tab=orders")).toBe("/seller/cabinet?tab=orders");
    expect(notificationTarget("https://evil.example")).toBe("/account/notifications");
    expect(notificationTarget("/seller/cabinet?tab=clients")).toBe("/account/notifications");
    expect(notificationTarget(null)).toBe("/account/notifications");
  });

  it("форматирует даты запроса и истории", () => {
    expect(formatDateRu("2026-12-31")).toBe("31.12.2026");
    expect(formatDateRu("bad")).toBe("bad");
    const stamp = formatDateTimeMoscow("2026-12-25T11:30:00Z");
    expect(stamp).toContain("25.12.2026");
    expect(stamp).toContain("14:30");
  });
});
