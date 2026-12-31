import { describe, expect, it } from "vitest";
import { addPracticePayment, initialOrder, orderDraft, orderState } from "./practice-order";

describe("practice payment history", () => {
  it("adds partial payments once and rejects overpayment", () => {
    const first = addPracticePayment({ ...initialOrder, answer: "500" });
    expect(orderState(first).balance.toPay).toBe(150000);
    expect(addPracticePayment(first).payments).toEqual([50000]);
    const second = addPracticePayment({ ...first, answer: "1500" });
    expect(second.stage).toBe("paid");
    expect(orderState(second).receipts).toEqual([100000, 50000, 150000]);
    expect(addPracticePayment({ ...second, answer: "1" }).payments).toHaveLength(2);
    const refunded = { ...second, fullReturn: true, cancelledReceipts: [0, 1, 2] };
    expect(orderState(refunded).balance.received).toBe(0);
    expect(orderDraft.safeParse(refunded).success).toBe(true);
  });
  it("restores old single-payment drafts and rejects invalid histories", () => {
    const old = orderDraft.parse({
      scenario: "payment",
      newPrice: "250000",
      stage: "paid",
      answer: "200000",
      hint: "",
    });
    expect(old.payments).toEqual([200000]);
    expect(old.answer).toBe("2000");
    expect(orderDraft.safeParse({ ...initialOrder, payments: [350000] }).success).toBe(false);
    expect(orderDraft.safeParse({ ...initialOrder, fullReturn: true }).success).toBe(false);
    expect(
      orderDraft.safeParse({ ...initialOrder, scenario: "change", newPrice: "80000" }).success
    ).toBe(true);
  });
});
