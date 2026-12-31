import { ActionPanel } from "@/components/ui/action-panel";
import { BookingDate } from "./booking-date";
import { WorkForm } from "./work-form";
import { field, primary } from "./work-styles";

export function RescheduleOrder({
  id,
  version,
  date,
  time,
  today,
}: {
  id: string;
  version: number;
  date: string;
  time: string | null;
  today: string;
}) {
  return (
    <ActionPanel title="Перенести дату">
      <WorkForm>
        <div className="space-y-4">
          <input type="hidden" name="op" value="reschedule" />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="version" value={version} />
          <p className="text-sm">
            Сейчас выдача {date.split("-").reverse().join(".")}
            {time ? " в " + time.slice(0, 5) : ", время не указано"}. Время, цена и прочие условия
            сохранятся.
          </p>
          <BookingDate order={id} today={today} label="Новая дата выдачи" />
          <label className="block text-sm font-bold">
            Причина переноса
            <textarea
              className={field}
              name="note"
              rows={3}
              minLength={3}
              maxLength={350}
              required
              placeholder="Например, клиент перенёс праздник"
            />
          </label>
          <p className="text-sm">
            Причина останется в вашей истории. Клиенту сообщите о переносе самостоятельно. Сроки
            связанных дел проверьте отдельно.
          </p>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input
              className="accent-primary size-5 shrink-0"
              type="checkbox"
              name="agreed"
              required
            />
            Согласовал новую дату с клиентом, успею подготовить заказ. Время, цена и остальные
            условия не меняются.
          </label>
          <button className={primary}>Сохранить новую дату</button>
        </div>
      </WorkForm>
    </ActionPanel>
  );
}
