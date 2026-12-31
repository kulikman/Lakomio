import { z } from "zod";
import { bookingMessages } from "./calendar";

export function rescheduleSchema(today: string) {
  return z.object({
    id: z.uuid(),
    version: z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(2147483646)),
    eventDate: z.iso.date().refine((value) => value >= today),
    note: z.string().trim().min(3).max(350),
    agreed: z.literal("on"),
  });
}

export const rescheduleMessages: Record<string, string> = {
  ...bookingMessages,
  open: "Новая дата доступна сейчас. До сохранения заказ остаётся на прежней дате.",
  closed: "На эту дату мастерская закрыта: выходной или отпуск.",
  stale: "Дата или статус заказа изменились на другом устройстве. Обновите страницу.",
  same_date: "Выберите другую дату выдачи.",
  status: "Этот заказ уже нельзя перенести. Обновите страницу и проверьте его статус.",
  agreement: "Сначала согласуйте новую дату с клиентом и подтвердите возможность подготовки.",
  note: "Укажите причину переноса — от 3 до 350 знаков.",
};
