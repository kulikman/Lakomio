import { z } from "zod";

export function shoppingAdvance(value: unknown) {
  return typeof value === "string" && ["1", "2", "3", "7"].includes(value) ? Number(value) : 0;
}

export function shoppingDay(day: string, offset: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function shoppingPeriod(today: string, from?: string, to?: string) {
  const first = from ?? today;
  const last = to ?? shoppingDay(today, 6);
  return z.iso.date().safeParse(first).success &&
    z.iso.date().safeParse(last).success &&
    first <= last
    ? { from: first, to: last }
    : null;
}

// Each deadline gives the cumulative shortage. Buy just the extra whole packs
// needed by that deadline, using the unrounded price of the source receipt.
export function packSchedule(
  shortages: string[],
  packSize100: number | null,
  price: { amount: number; packs: number } | null
) {
  let previousShortage = BigInt(0);
  let bought = BigInt(0);
  let spent = BigInt(0);
  return shortages.map((raw) => {
    const shortage = BigInt(raw);
    const increased = shortage > previousShortage;
    previousShortage = shortage;
    if (!packSize100)
      return increased ? { packs: null, cost: null } : { packs: BigInt(0), cost: BigInt(0) };
    const size = BigInt(packSize100);
    const total = (shortage + size - BigInt(1)) / size;
    const packs = total - bought;
    bought = total;
    if (!price) return { packs, cost: packs === BigInt(0) ? BigInt(0) : null };
    const divisor = BigInt(price.packs);
    const totalCost = (total * BigInt(price.amount) + divisor / BigInt(2)) / divisor;
    const cost = totalCost - spent;
    spent = totalCost;
    return { packs, cost };
  });
}
