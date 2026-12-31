import { describe, expect, it } from "vitest";
import { formatScheduleChange } from "./history";

describe("история переноса", () => {
  it("сохраняет календарные даты на границе года без пересчёта часового пояса", () => {
    expect(
      formatScheduleChange({
        kind: "reschedule",
        previous_date: "2026-12-31",
        next_date: "2027-01-02",
      })
    ).toBe("31.12.2026 → 02.01.2027");
  });
  it("не выдаёт прежнее событие статуса или неполные данные за перенос", () => {
    expect(formatScheduleChange({})).toBeNull();
    expect(
      formatScheduleChange({ kind: "stage", previous_date: "2027-01-02", next_date: "2027-01-03" })
    ).toBeNull();
    expect(
      formatScheduleChange({ kind: "reschedule", previous_date: null, next_date: "2027-01-03" })
    ).toBeNull();
  });
});
