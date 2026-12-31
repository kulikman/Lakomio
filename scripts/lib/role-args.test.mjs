import { describe, expect, it } from "vitest";

import { parseRoleArgs } from "./role-args.mjs";

describe("parseRoleArgs", () => {
  it("принимает UUID и роль", () => {
    expect(parseRoleArgs(["6c9282d9-2cf1-4c64-ac9c-6be7e8e9417a", "admin"])).toEqual({
      userId: "6c9282d9-2cf1-4c64-ac9c-6be7e8e9417a",
      role: "admin",
    });
  });

  it("нормализует телефон с пробелами и скобками", () => {
    expect(parseRoleArgs(["+7 (999) 000-00-00", "moderator"])).toEqual({
      phone: "+79990000000",
      role: "moderator",
    });
  });

  it("отклоняет неизвестную роль", () => {
    expect(() => parseRoleArgs(["+79990000000", "owner"])).toThrow(/Неизвестная роль/);
  });

  it("направляет выдачу seller через подтверждение заявки", () => {
    expect(() => parseRoleArgs(["+79990000000", "seller"])).toThrow(/подтверждении заявки/);
  });

  it("отклоняет телефон без международного формата", () => {
    expect(() => parseRoleArgs(["89990000000", "admin"])).toThrow(/международном формате/);
  });

  it("требует аргументы", () => {
    expect(() => parseRoleArgs([])).toThrow(/Укажите телефон/);
    expect(() => parseRoleArgs(["+79990000000"])).toThrow(/Укажите роль/);
  });
});
