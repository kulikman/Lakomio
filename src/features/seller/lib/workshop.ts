import { z } from "zod";
import type { WorkStatus } from "@/types/database";

export const amount = z
  .string()
  .trim()
  .regex(/^\d{1,8}([.,]\d{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(/[.,]/);
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  })
  .pipe(z.number().int().min(1).max(1000000000));
const optionalNumber = z.union([
  z.literal("").transform(() => null),
  z.coerce.number().int().min(1).max(1000000),
]);
export const dessert = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(20).max(2000),
  price: amount,
  hours: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().max(720)),
  weight: optionalNumber,
  portions: optionalNumber,
});
export const stageLabels: Record<WorkStatus, string> = {
  request_submitted: "Новый запрос",
  clarification: "Уточнение",
  quoted: "Цена предложена",
  confirmed: "Подтверждён",
  in_production: "В работе",
  ready: "К выдаче",
  completed: "Выдан",
  declined: "Отклонён",
  cancelled: "Отменён",
};
export const nextSteps: Record<WorkStatus, WorkStatus[]> = {
  request_submitted: ["clarification", "quoted", "declined"],
  clarification: ["quoted", "declined"],
  quoted: ["confirmed", "clarification", "declined"],
  confirmed: ["in_production", "cancelled"],
  in_production: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  declined: [],
  cancelled: [],
};
export const stages = z.enum(Object.keys(stageLabels) as WorkStatus[]);
export function monthGrid(input: string | undefined, today: string) {
  const month =
    typeof input === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(input) ? input : today.slice(0, 7);
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7));
  const date = (shift: number) => new Date(Date.UTC(year, index - 1 + shift, 1));
  const stamp = (shift: number) => date(shift).toISOString().slice(0, 7);
  const length = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return {
    month,
    offset: (date(0).getUTCDay() + 6) % 7,
    days: Array.from({ length }, (_, i) => month + "-" + String(i + 1).padStart(2, "0")),
    title: date(0).toLocaleDateString("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" }),
    prev: stamp(-1),
    next: stamp(1),
  };
}
