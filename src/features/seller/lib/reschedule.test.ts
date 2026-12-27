import { describe, expect, it } from "vitest";
import { rescheduleSchema } from "./reschedule";

const form = {
  id: "40000000-0000-4000-8000-000000000001",
  version: "2",
  eventDate: "2027-01-03",
  note: "  Клиент перенёс праздник  ",
  agreed: "on",
};
describe("перенос принятого заказа", () => {
  it("принимает новую дату, версию и согласованную причину", () => {
    expect(rescheduleSchema("2027-01-02").parse(form)).toEqual({
      ...form,
      version: 2,
      note: "Клиент перенёс праздник",
    });
  });
  it("не принимает прошлую/неверную дату, пустую причину и несогласованный перенос", () => {
    for (const change of [
      { id: "чужой" },
      { version: "0" },
      { version: "2.5" },
      { eventDate: "2027-01-01" },
      { eventDate: "2027-02-29" },
      { note: "\u00a0" },
      { note: "я".repeat(351) },
      { agreed: "" },
    ])
      expect(rescheduleSchema("2027-01-02").safeParse({ ...form, ...change }).success).toBe(false);
  });
});
