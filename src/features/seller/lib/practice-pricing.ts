import { formatKopecks } from "@/domain/catalog/money";

export function hundredths(value: string) {
  const match = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : NaN;
}

export function rubles(amountKopecks: number) {
  return (
    (amountKopecks < 0 ? "−" : "") +
    formatKopecks({ amountKopecks: Math.abs(amountKopecks), currency: "RUB" })
  );
}

export function costForWeight(batch: number | null, yieldGrams: string, itemGrams: string) {
  const total = hundredths(yieldGrams);
  const part = hundredths(itemGrams);
  if (batch === null || !(total > 0 && part > 0 && part <= 100000000)) return null;
  const divisor = BigInt(total);
  const cost = Number((BigInt(batch) * BigInt(part) + divisor / BigInt(2)) / divisor);
  return Number.isSafeInteger(cost) ? cost : null;
}

export function minimumPrice(costAndLabour: number, rate: number) {
  if (!Number.isSafeInteger(costAndLabour) || costAndLabour < 0 || ![4, 6].includes(rate))
    return NaN;
  // Find the first gross price whose net covers costs after rounding tax to the nearest kopeck.
  const cost = BigInt(costAndLabour);
  const gross = (cost * BigInt(100)) / BigInt(100 - rate);
  const tax = (gross * BigInt(rate) + BigInt(50)) / BigInt(100);
  const floor = Number(gross - tax >= cost ? gross : gross + BigInt(1));
  return Number.isSafeInteger(floor) ? floor : NaN;
}

export function maximumDiscount(price: number, minimum: number) {
  if (
    !Number.isSafeInteger(price) ||
    !Number.isSafeInteger(minimum) ||
    minimum < 0 ||
    price < minimum
  )
    return null;
  if (price === minimum) return 0;
  // The final price is rounded to a kopeck; a half-kopeck rounds up to the floor.
  return Math.min(
    10000,
    Number((BigInt(price - minimum) * BigInt(10000) + BigInt(5000)) / BigInt(price))
  );
}

export function discountedPrice(price: number, discount: number, minimum: number) {
  const limit = maximumDiscount(price, minimum);
  if (limit === null || !Number.isInteger(discount) || discount < 0 || discount > limit)
    return null;
  return Number((BigInt(price) * BigInt(10000 - discount) + BigInt(5000)) / BigInt(10000));
}

export function paymentBalance(price: number, paid: number, returned: number) {
  if (
    ![price, paid, returned].every((value) => Number.isSafeInteger(value) && value >= 0) ||
    returned > paid
  )
    return null;
  const received = paid - returned;
  return {
    received,
    toPay: Math.max(0, price - received),
    toReturn: Math.max(0, received - price),
  };
}

export function recipeSnapshot(value: {
  lines: { name: string; grams: string; rubKg: string }[];
  yieldGrams: string;
  weight: string | number | null;
  extra: string;
}) {
  const numeric = (text: string) => {
    const parsed = hundredths(text || "0");
    return Number.isFinite(parsed) ? parsed : text;
  };
  return JSON.stringify({
    lines: value.lines.map((line) => ({
      name: line.name.trim(),
      grams: numeric(line.grams),
      rubKg: line.rubKg.trim() === "" ? null : numeric(line.rubKg),
    })),
    yieldGrams: numeric(value.yieldGrams),
    weight: numeric(String(value.weight ?? "")),
    extra: numeric(value.extra),
  });
}
