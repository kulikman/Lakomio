import { describe, expect, it } from "vitest";
import { externalCustomerSchema, manualOrderSchema } from "./manual-order";

const sample = {
  customer: "",
  name: "Мария",
  phone: "",
  contact: "@maria",
  preferences: "",
  source: "telegram",
  eventDate: "2027-01-03",
  eventTime: "",
  portions: "",
  brief: "Медовик 2 кг, без надписи",
  price: "",
};
const schema = manualOrderSchema("2027-01-02");

describe("manual orders", () => {
  it("записывает клиента без аккаунта, телефона, порций и известной цены", () => {
    expect(schema.parse(sample)).toMatchObject({
      customer: null,
      name: "Мария",
      phone: null,
      contact: "@maria",
      portions: null,
      eventTime: null,
      price: null,
    });
  });
  it("сохраняет копейки, местное время и нормализованный телефон", () => {
    expect(
      schema.parse({
        ...sample,
        phone: "+7 (999) 000-00-01",
        price: "4800,50",
        eventTime: "15:30",
        portions: "8",
      })
    ).toMatchObject({
      phone: "+79990000001",
      price: 480050,
      eventTime: "15:30",
      portions: 8,
    });
  });
  it("выбирает сохранённого клиента без повторного ввода имени", () => {
    expect(
      schema.parse({ ...sample, name: "", customer: "10000000-0000-4000-8000-000000000001" })
        .customer
    ).toBe("10000000-0000-4000-8000-000000000001");
  });
  it("отклоняет неверные ссылки, дату, время, источник, цену и количество", () => {
    for (const change of [
      { customer: "other" },
      { name: "  " },
      { eventDate: "2027-01-01" },
      { eventDate: "2027-02-29" },
      { eventTime: "24:00" },
      { eventTime: "12:60" },
      { source: "lakomio" },
      { source: "" },
      { price: "0" },
      { price: "1e3" },
      { portions: "0" },
      { portions: "2.5" },
      { phone: "@someone" },
      { brief: "  " },
    ])
      expect(schema.safeParse({ ...sample, ...change }).success, JSON.stringify(change)).toBe(
        false
      );
  });
});

describe("external customers", () => {
  it("требует имя, сохраняет необязательные контакты и приватную заметку", () => {
    expect(
      externalCustomerSchema.parse({
        name: "  Мария  ",
        phone: "",
        contact: "  @maria  ",
        preferences: "Любит медовик",
      })
    ).toEqual({ name: "Мария", phone: null, contact: "@maria", preferences: "Любит медовик" });
    expect(externalCustomerSchema.safeParse({ ...sample, name: " " }).success).toBe(false);
  });
});
