import { describe, expect, it } from "vitest";

import { extractProductRows } from "./rows";

describe("extractProductRows", () => {
  it("возвращает пустой список, когда данных нет", () => {
    expect(extractProductRows(null)).toEqual([]);
    expect(extractProductRows(undefined)).toEqual([]);
    expect(extractProductRows([])).toEqual([]);
  });

  it("не падает на неожиданном ответе", () => {
    expect(extractProductRows({ message: "permission denied" } as never)).toEqual([]);
  });
});
