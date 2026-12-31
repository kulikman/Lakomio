export type ScheduleChange = {
  kind?: string;
  previous_date?: string | null;
  next_date?: string | null;
};

export function formatScheduleChange(event: ScheduleChange) {
  if (event.kind !== "reschedule" || !event.previous_date || !event.next_date) return null;
  const date = (value: string) => value.split("-").reverse().join(".");
  return `${date(event.previous_date)} → ${date(event.next_date)}`;
}
