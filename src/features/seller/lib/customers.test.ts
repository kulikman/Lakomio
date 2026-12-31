import { expect, it } from "vitest";
import { csvCell } from "./customers";
it("сохраняет кавычки и не исполняет формулы в экспортируемых полях", () => {
  expect(csvCell("  =1+1")).toBe('"\'  =1+1"');
  expect(csvCell('Имя; "Анна"')).toBe('"Имя; ""Анна"""');
  expect(csvCell("+70000000000")).toBe('"\'+70000000000"');
});
it("оставляет отсутствующий контакт пустым", () => {
  expect(csvCell(null)).toBe('""');
});
