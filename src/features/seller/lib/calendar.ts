import { z } from "zod";
import { amount } from "./workshop";

const limit = (max: number) =>
  z.union([
    z.literal("").transform(() => null),
    z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(max)),
  ]);
export const calendarSchema = z.object({
  days: z
    .array(z.coerce.number().int().min(1).max(7))
    .max(7)
    .transform((days) => [...new Set(days)].sort()),
  daily: limit(999),
  weekly: limit(9999),
  notice: z.coerce.number().int().min(0).max(365),
  version: z.coerce.number().int().min(0).max(2147483646),
});

export function repeatSchema(today: string) {
  return z.object({
    source: z.uuid(),
    eventDate: z.iso.date().refine((value) => value >= today),
    eventTime: z.union([
      z.literal("").transform(() => null),
      z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    ]),
    portions: z.union([
      z.literal("").transform(() => null),
      z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(1000)),
    ]),
    brief: z.string().trim().min(3).max(1000),
    terms: z.string().trim().min(3).max(500),
    price: amount,
    checked: z.literal("on"),
  });
}

export const bookingMessages: Record<string, string> = {
  open: "Дата доступна сейчас. До подтверждения место не забронировано.",
  closed: "Мастерская не принимает новые заказы на эту дату: выходной или отпуск.",
  too_soon: "Недостаточно времени на приготовление. Выберите более позднюю дату.",
  full: "На эту дату все места заняты. Выберите другой день.",
  week_full: "На эту неделю все места заняты. Выберите другую неделю.",
  past: "Дата выдачи прошла.",
  missing: "Календарь недоступен. Обновите страницу.",
};
