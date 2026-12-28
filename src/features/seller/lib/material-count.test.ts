import { describe, expect, it } from "vitest";
import { materialQuantity, countDifference } from "./material-count";

describe("инвентаризация и расход материалов", () => {
  it("принимает явный ноль, сотые грамма и миллилитра и целые штуки", () => {
    expect(materialQuantity("0", "g")).toBe("0");
    expect(materialQuantity(" 920,05 ", "g")).toBe("92005");
    expect(materialQuantity("1.2", "ml")).toBe("120");
    expect(materialQuantity("2,00", "pc")).toBe("200");
    for (const raw of ["", "-1", "1,2", "1.001", "1e3"])
      expect(materialQuantity(raw, "pc")).toBeNull();
  });
  it("сверяет количество с остатком, в том числе меньше грамма и вне точности Number", () => {
    expect(countDifference("100000", "920", "g")).toBe("Меньше на 80 г");
    expect(countDifference("150", "1,45", "ml")).toBe("Меньше на 0,05 мл");
    expect(countDifference("9007199254740991", "90071992547409,92", "g")).toBe("Больше на 0,01 г");
    expect(countDifference("0", "0", "pc")).toBe("Остаток совпадает");
    expect(countDifference("100", "", "g")).toBeNull();
  });
});
