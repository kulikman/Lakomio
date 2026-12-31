import { quantityText, units } from "./purchase";

export type MaterialUnit = "g" | "ml" | "pc";

export function materialQuantity(raw: string, unit: MaterialUnit) {
  const match = /^(\d{1,17})(?:[.,](\d{1,2}))?$/.exec(raw.trim());
  if (!match) return null;
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const value = BigInt(match[1]! + fraction);
  if ((unit === "pc" && fraction !== "00") || value > BigInt("9223372036854775807")) return null;
  return value.toString();
}

export function countDifference(before100: string, counted: string, unit: MaterialUnit) {
  const actual = materialQuantity(counted, unit);
  if (actual === null) return null;
  const delta = BigInt(actual) - BigInt(before100);
  if (delta === BigInt(0)) return "Остаток совпадает";
  return `${delta > 0 ? "Больше" : "Меньше"} на ${quantityText(delta < 0 ? String(-delta) : String(delta))} ${units[unit]}`;
}
