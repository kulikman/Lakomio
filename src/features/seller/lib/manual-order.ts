import { z } from "zod";
import { phoneSchema } from "@/lib/validations";
import { amount } from "./workshop";

export const manualSources = {
  phone: "Звонок",
  telegram: "Telegram",
  vk: "VK",
  in_person: "Лично",
  other: "Другое",
};
const optionalPhone = z.union([z.literal("").transform(() => null), phoneSchema]);
const customerFields = {
  name: z.string().trim().max(100),
  phone: optionalPhone,
  contact: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null),
  preferences: z.string().trim().max(1000),
};
export const externalCustomerSchema = z.object({
  ...customerFields,
  name: z.string().trim().min(1).max(100),
});

export function manualOrderSchema(today: string) {
  return z
    .object({
      ...customerFields,
      customer: z.union([z.literal("").transform(() => null), z.uuid()]),
      source: z.enum(["phone", "telegram", "vk", "in_person", "other"]),
      eventDate: z.iso.date().refine((day) => day >= today),
      eventTime: z.union([
        z.literal("").transform(() => null),
        z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
      ]),
      portions: z.union([
        z.literal("").transform(() => null),
        z
          .string()
          .regex(/^\d{1,4}$/)
          .transform(Number)
          .pipe(z.number().int().min(1).max(1000)),
      ]),
      brief: z.string().trim().min(3).max(500),
      price: z.union([z.literal("").transform(() => null), amount]),
    })
    .superRefine((value, ctx) => {
      if (!value.customer && !value.name)
        ctx.addIssue({ code: "custom", path: ["name"], message: "Укажите имя клиента." });
    });
}
