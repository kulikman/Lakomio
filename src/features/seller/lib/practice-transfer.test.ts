import { describe, expect, it } from "vitest";
import { decodePracticeArchive, practiceArchiveData, recipeArchiveData } from "./practice-transfer";
import { recipeSnapshot } from "./practice-pricing";

describe("practice archive", () => {
  it("accepts only known study sections and leaves credentials outside the format", () => {
    const file = {
      format: "lakomio-first-order",
      version: 1,
      kind: "practice",
      data: { step: "pricing", "own-mode": true },
    };
    expect(practiceArchiveData(decodePracticeArchive(JSON.stringify(file)))).toEqual(file.data);
    expect(() => recipeArchiveData(decodePracticeArchive(JSON.stringify(file)))).toThrow();
    expect(() =>
      decodePracticeArchive(JSON.stringify({ ...file, data: { token: "private" } }))
    ).toThrow();
    expect(() => decodePracticeArchive("{broken")).toThrow();
    expect(() => decodePracticeArchive(JSON.stringify({ ...file, version: 99 }))).toThrow();
    expect(() => decodePracticeArchive(" ".repeat(200001))).toThrow();
  });
  it("detects changed costs but ignores decimal separators", () => {
    const recipe = {
      lines: [{ name: "Вишня", grams: "300", rubKg: "150,50" }],
      yieldGrams: "200",
      extra: "",
      weight: 100,
    };
    expect(recipeSnapshot(recipe)).toBe(
      recipeSnapshot({ ...recipe, lines: [{ ...recipe.lines[0]!, rubKg: "150.50" }], extra: "0" })
    );
    expect(recipeSnapshot(recipe)).not.toBe(
      recipeSnapshot({ ...recipe, lines: [{ ...recipe.lines[0]!, rubKg: "200" }] })
    );
    expect(recipeSnapshot({ ...recipe, lines: [{ ...recipe.lines[0]!, rubKg: "" }] })).not.toBe(
      recipeSnapshot({ ...recipe, lines: [{ ...recipe.lines[0]!, rubKg: "0" }] })
    );
  });
});
