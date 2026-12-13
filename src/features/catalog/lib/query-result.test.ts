import { describe, expect, it, vi } from "vitest";

import { unwrapCatalogRows } from "./query-result";

describe("unwrapCatalogRows", () => {
  it("возвращает строки при успешном ответе", () => {
    expect(unwrapCatalogRows({ data: [{ id: "p1" }], error: null })).toEqual([{ id: "p1" }]);
  });

  it("возвращает пустой список, когда данных нет", () => {
    expect(unwrapCatalogRows({ data: null, error: null })).toEqual([]);
  });

  it("бросает ошибку вместо пустого каталога при сбое запроса", () => {
    const onError = vi.fn();

    expect(() => unwrapCatalogRows({ data: null, error: { message: "boom" } }, onError)).toThrow(
      /не удалось получить/i
    );
    expect(onError).toHaveBeenCalledWith({ message: "boom" });
  });
});
