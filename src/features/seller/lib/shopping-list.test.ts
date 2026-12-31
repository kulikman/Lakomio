import { describe, expect, it } from "vitest";
import { packSchedule, shoppingPeriod, shoppingDay, shoppingAdvance } from "./shopping-list";

describe("покупки по датам", () => {
  it("переносит запас целой пачки на следующую дату и округляет общую стоимость до копейки", () => {
    const dates = packSchedule(["0", "600", "900", "1100", "1900", "2100"], 1000, {
      amount: 100,
      packs: 3,
    });
    expect(dates.map((day) => day.packs)).toEqual([
      BigInt(0),
      BigInt(1),
      BigInt(0),
      BigInt(1),
      BigInt(0),
      BigInt(1),
    ]);
    expect(dates.map((day) => day.cost)).toEqual([
      BigInt(0),
      BigInt(33),
      BigInt(0),
      BigInt(34),
      BigInt(0),
      BigInt(33),
    ]);
  });
  it("показывает неизвестную фасовку и цену только когда действительно нужна закупка", () => {
    expect(packSchedule(["0", "100"], null, null)).toEqual([
      { packs: BigInt(0), cost: BigInt(0) },
      { packs: null, cost: null },
    ]);
    expect(packSchedule(["1"], 100, null)).toEqual([{ packs: BigInt(1), cost: null }]);
    expect(packSchedule(["1"], 100, { amount: 0, packs: 1 })).toEqual([
      { packs: BigInt(1), cost: BigInt(0) },
    ]);
  });
  it("считает большие остатки точно", () => {
    expect(packSchedule(["9007199254740993"], 100, null)[0]?.packs).toBe(BigInt(90071992547410));
  });
  it("восстанавливает выбранный срок после приёмки и обновления страницы", () => {
    expect(shoppingAdvance("2")).toBe(2);
    expect(shoppingAdvance(null)).toBe(0);
    expect(shoppingAdvance("-7")).toBe(0);
  });
  it("сдвигает срок покупки раньше выдачи через границу месяца", () => {
    expect(shoppingDay("2028-03-01", -1)).toBe("2028-02-29");
  });
  it("по умолчанию открывает семь дат мастерской и проверяет обе границы периода", () => {
    expect(shoppingPeriod("2027-12-29")).toEqual({ from: "2027-12-29", to: "2028-01-04" });
    expect(shoppingPeriod("2027-01-01", "2027-02-02", "2027-02-02")).toEqual({
      from: "2027-02-02",
      to: "2027-02-02",
    });
    expect(shoppingPeriod("2027-01-01", "2027-02-30", "2027-03-01")).toBeNull();
    expect(shoppingPeriod("2027-01-01", "2027-02-02", "2027-02-01")).toBeNull();
  });
});
