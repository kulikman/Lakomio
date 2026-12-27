import { describe, expect, it } from "vitest";
import { calendarSchema, repeatSchema } from "./calendar";

describe("расписание и повтор", () => {
  it("нормализует дни и пустые лимиты, допускает все выходные", () => {
    expect(
      calendarSchema.parse({
        days: ["7", "1", "1"],
        daily: "",
        weekly: "12",
        notice: "2",
        version: "0",
      })
    ).toEqual({ days: [1, 7], daily: null, weekly: 12, notice: 2, version: 0 });
    expect(
      calendarSchema.safeParse({ days: [], daily: "0", weekly: "0", notice: "0", version: "1" })
        .success
    ).toBe(true);
  });
  it("отклоняет неверные дни, дробные лимиты, срок и версию", () => {
    const base = { days: ["1"], daily: "2", weekly: "10", notice: "0", version: "1" };
    for (const change of [
      { days: [0] },
      { days: [8] },
      { daily: "-1" },
      { daily: "2.5" },
      { weekly: "10000" },
      { notice: "366" },
      { version: "-1" },
    ])
      expect(calendarSchema.safeParse({ ...base, ...change }).success).toBe(false);
  });
  const repeat = {
    source: "40000000-0000-4000-8000-000000000001",
    eventDate: "2027-01-03",
    eventTime: "",
    portions: "8",
    brief: "Медовик",
    terms: "Самовывоз после согласования",
    price: "4500,50",
    checked: "on",
  };
  it("сохраняет новую цену в копейках и новые условия", () => {
    expect(repeatSchema("2027-01-02").parse(repeat)).toMatchObject({
      price: 450050,
      portions: 8,
      eventTime: null,
    });
  });
  it("требует новую дату, цену, условия и повторную проверку", () => {
    for (const change of [
      { source: "чужой" },
      { eventDate: "2027-01-01" },
      { eventDate: "2027-02-29" },
      { eventTime: "24:00" },
      { price: "" },
      { terms: " " },
      { checked: "" },
      { portions: "0" },
    ])
      expect(repeatSchema("2027-01-02").safeParse({ ...repeat, ...change }).success).toBe(false);
  });
});
