import { describe, expect, it } from "vitest";

import { resolveRoleGate } from "./role-gate";

describe("resolveRoleGate", () => {
  it("отправляет анонима на вход", () => {
    expect(resolveRoleGate([], ["admin"])).toBe("login");
  });

  it("запрещает чужую роль", () => {
    expect(resolveRoleGate(["buyer"], ["admin", "moderator"])).toBe("forbidden");
  });

  it("пропускает при совпадении любой из ролей", () => {
    expect(resolveRoleGate(["buyer", "moderator"], ["admin", "moderator"])).toBe("ok");
  });

  it("пропускает любую роль, если список пуст", () => {
    expect(resolveRoleGate(["buyer"], [])).toBe("ok");
  });
});
