import { z } from "zod";

export const modeDraft = z.boolean();
export const taxDraft = z.enum(["none", "deposit", "gift"]);
export const progressDraft = z.enum(["tax", "receipt", "pricing", "finish"]);

const input = z.string().max(10);
export const priceDraft = z.object({
  values: z.object({ price: input, cost: input, hours: input, hourly: input }),
  expenses: z.object({
    packaging: input,
    delivery: input,
    utilities: input,
    losses: input,
    equipment: input,
    commission: input,
  }),
  discount: z.string().max(6),
  rate: z.union([z.literal(4), z.literal(6)]),
});

export const recipeDraft = z.object({
  lines: z
    .array(
      z.object({ name: z.string().max(100), grams: z.string().max(10), rubKg: z.string().max(10) })
    )
    .min(1)
    .max(50),
  yieldGrams: z.string().max(10),
  weight: z.string().max(10),
  extra: z.string().max(10),
  source: z.string().max(20000).optional(),
});

export const receiptDraft = z.object({
  state: z.enum(["draft", "issuedWrong", "cancelled", "issuedRight", "refunded"]),
  amount: z.enum(["", "1000", "3000"]),
  reason: z.enum(["", "error", "refund"]),
  hint: z.string().max(500),
});
