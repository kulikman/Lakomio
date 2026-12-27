import { z } from "zod";

export const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  due: z.string().refine((value) => {
    const [day, time = ""] = value.split("T");
    return (
      z.iso.date().safeParse(day).success &&
      /^\d{2}:\d{2}$/.test(time ?? "") &&
      Number(time.slice(0, 2)) < 24 &&
      Number(time.slice(3)) < 60 &&
      value.length === 16
    );
  }),
  link: z.union([
    z.literal(""),
    z.string().refine((value) => {
      const [kind = "", id] = value.split(":");
      return (
        value.split(":").length === 2 &&
        ["order", "account", "external"].includes(kind) &&
        z.uuid().safeParse(id).success
      );
    }),
  ]),
});

export function taskDay(date: Date, zone: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(date);
}

export function nextDay(day: string) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function taskLocalTime(instant: string, zone: string) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const part = (key: string) => parts.find((p) => p.type === key)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}
