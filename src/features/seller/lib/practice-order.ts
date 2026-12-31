import { z } from "zod";
import { hundredths, paymentBalance } from "./practice-pricing";

export const orderDraft = z
  .object({
    scenario: z.enum(["payment", "change", "partial"]),
    newPrice: z.enum(["250000", "350000", "80000"]),
    stage: z.enum(["start", "returned", "cancelled", "corrected", "paid"]),
    answer: z.string().max(10),
    hint: z.string().max(300),
    version: z.literal(2).optional(),
    payments: z.array(z.number().int().positive().max(350000)).max(20).optional(),
    fullReturn: z.boolean().default(false),
    cancelledReceipts: z.array(z.number().int().min(0).max(20)).max(21).default([]),
  })
  .transform((value) => {
    const price =
      value.scenario === "partial"
        ? 270000
        : value.scenario === "change"
          ? Number(value.newPrice)
          : 300000;
    const refund = value.scenario === "partial" ? 30000 : Math.max(0, 100000 - price);
    const legacyPaid = value.stage === "paid" ? Math.max(0, price - 100000 + refund) : 0;
    return {
      ...value,
      version: 2 as const,
      answer:
        value.version === 2 ? value.answer : value.answer ? String(Number(value.answer) / 100) : "",
      payments: value.payments ?? (legacyPaid ? [legacyPaid] : []),
    };
  })
  .superRefine((value, ctx) => {
    const state = orderState(value);
    if (
      (state.receivedBeforeReturn > state.price &&
        !(value.stage === "start" && state.refund > 0 && !value.payments.length)) ||
      (value.stage === "paid" && state.receivedBeforeReturn !== state.price) ||
      (value.fullReturn && state.receivedBeforeReturn !== state.price) ||
      (state.refund > 0 && value.stage === "start" && value.payments.length) ||
      value.cancelledReceipts.some((index) => index > value.payments.length) ||
      new Set(value.cancelledReceipts).size !== value.cancelledReceipts.length ||
      (!value.fullReturn && value.cancelledReceipts.length)
    )
      ctx.addIssue({ code: "custom", message: "Проверьте платежи учебного заказа." });
  });

export type OrderDraft = z.output<typeof orderDraft>;

export const initialOrder: OrderDraft = {
  scenario: "payment",
  newPrice: "250000",
  stage: "start",
  answer: "",
  hint: "",
  version: 2,
  payments: [],
  fullReturn: false,
  cancelledReceipts: [],
};

export function orderState(value: {
  scenario: string;
  newPrice: string;
  stage: string;
  payments: number[];
  fullReturn: boolean;
}) {
  const price =
    value.scenario === "partial"
      ? 270000
      : value.scenario === "change"
        ? Number(value.newPrice)
        : 300000;
  const refund = value.scenario === "partial" ? 30000 : Math.max(0, 100000 - price);
  const returned = value.stage === "start" ? 0 : refund;
  const receivedBeforeReturn =
    100000 - returned + value.payments.reduce((sum, amount) => sum + amount, 0);
  const balance = paymentBalance(
    value.fullReturn ? 0 : price,
    100000 + value.payments.reduce((sum, amount) => sum + amount, 0),
    returned + (value.fullReturn ? price : 0)
  )!;
  return {
    price,
    refund,
    returned,
    receivedBeforeReturn,
    balance,
    receipts: [100000 - returned, ...value.payments],
  };
}

export function addPracticePayment(value: OrderDraft) {
  const { balance, refund } = orderState(value);
  const amount = hundredths(value.answer);
  if (
    value.fullReturn ||
    (refund > 0 && value.stage !== "corrected") ||
    value.payments.length >= 20 ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > balance.toPay
  ) {
    return {
      ...value,
      hint: "Введите поступившую сумму больше нуля и не больше остатка. Сначала завершите возврат, если он нужен.",
    };
  }
  return {
    ...value,
    payments: [...value.payments, amount],
    answer: "",
    hint: "",
    stage: amount === balance.toPay ? ("paid" as const) : value.stage,
  };
}
