/**
 * Money in the catalog domain.
 *
 * Prices are stored and passed around as integer minor units (kopecks) — the
 * same unit payment providers use — so no value ever passes through a float.
 * Formatting is done by hand instead of `Intl` so the output is identical in
 * every runtime and can be asserted exactly in tests.
 */

export type Currency = "RUB";

export interface Money {
  amountKopecks: number;
  currency: Currency;
}

const CURRENCY_SIGNS: Record<Currency, string> = {
  RUB: "₽",
};

/** True when the value is a non-negative integer that survives JSON/JS number handling. */
export function isSafeAmount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function formatKopecks(money: Money): string {
  const { amountKopecks, currency } = money;

  if (!isSafeAmount(amountKopecks)) {
    throw new RangeError(`Некорректная сумма в копейках: ${String(amountKopecks)}`);
  }

  const sign = CURRENCY_SIGNS[currency];
  if (!sign) {
    throw new RangeError(`Неподдерживаемая валюта: ${String(currency)}`);
  }

  const rubles = Math.trunc(amountKopecks / 100);
  const kopecks = amountKopecks % 100;
  const grouped = String(rubles).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const fraction = kopecks === 0 ? "" : `,${String(kopecks).padStart(2, "0")}`;

  return `${grouped}${fraction} ${sign}`;
}
