import { describe, expect, it } from "vitest";
import { taskSchema, taskDay, nextDay, taskLocalTime } from "./tasks";

describe("дела мастерской", () => {
  it("принимает дело без связи и прошедший срок", () => {
    expect(
      taskSchema.parse({ title: "  Купить коробки  ", due: "2026-01-02T09:30", link: "" })
    ).toEqual({ title: "Купить коробки", due: "2026-01-02T09:30", link: "" });
  });
  it("проверяет календарную дату, время, название и тип связи", () => {
    for (const change of [
      { due: "2026-02-30T09:30" },
      { due: "2026-01-02T24:00" },
      { title: "\u00a0" },
      { title: "я".repeat(201) },
      { link: "external:wrong" },
      { link: "external:40000000-0000-4000-8000-000000000001:extra" },
      { link: "other:40000000-0000-4000-8000-000000000001" },
    ])
      expect(
        taskSchema.safeParse({ title: "Дело", due: "2026-01-02T09:30", link: "", ...change })
          .success
      ).toBe(false);
  });
  it("различает заказ и два вида клиента", () => {
    for (const kind of ["order", "account", "external"])
      expect(
        taskSchema.safeParse({
          title: "Уточнить",
          due: "2026-01-02T09:30",
          link: `${kind}:40000000-0000-4000-8000-000000000001`,
        }).success
      ).toBe(true);
  });
  it("считает день и срок в городе, независимо от устройства", () => {
    const now = new Date("2026-12-31T22:30:00Z");
    expect(taskDay(now, "Europe/Moscow")).toBe("2027-01-01");
    expect(taskDay(now, "America/New_York")).toBe("2026-12-31");
    expect(taskLocalTime(now.toISOString(), "Europe/Moscow")).toBe("2027-01-01T01:30");
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
  });
});
