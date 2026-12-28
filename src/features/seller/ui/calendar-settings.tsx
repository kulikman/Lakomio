import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { WorkForm } from "./work-form";
import { field, panel, primary, quiet } from "./work-styles";

export async function CalendarSettings({
  seller,
  today,
  zone,
  page,
  month,
  day,
}: {
  seller: string;
  today: string;
  zone: string;
  page: number;
  month: string;
  day: string;
}) {
  const db = await createClient();
  const { data: rules, error } = await db
    .from("workshop_calendar")
    .select("working_days,daily_slots,weekly_slots,notice_days,version")
    .eq("seller_id", seller)
    .maybeSingle();
  const { data: vacations, error: vacationError } = await db
    .from("workshop_vacations")
    .select("id,from_day,to_day")
    .eq("seller_id", seller)
    .is("cancelled_at", null)
    .gte("to_day", today)
    .order("from_day")
    .order("id")
    .range((page - 1) * 10, page * 10);
  if (error || vacationError) throw new Error("Не удалось загрузить настройки календаря.");
  const days = rules?.working_days ?? [1, 2, 3, 4, 5, 6, 7];
  const display = (value: string) => value.split("-").reverse().join(".");
  const href = (n: number) => ({ query: { tab: "calendar", month, day, vacationPage: n } });
  return (
    <details id="schedule" className={panel + " scroll-mt-24"}>
      <summary className="min-h-11 cursor-pointer text-lg font-extrabold">
        <h2 className="inline">Настроить расписание</h2>
      </summary>
      <p className="my-3 text-sm">
        Время мастерской — {zone}. Одно место — один заказ на дату выдачи. Рабочие смены и вес здесь
        не рассчитываются.
      </p>
      <WorkForm key={rules?.version ?? 0}>
        <div className="space-y-4">
          <input type="hidden" name="op" value="calendar_rules" />
          <input type="hidden" name="version" value={rules?.version ?? 0} />
          <fieldset>
            <legend className="mb-2 font-bold">Рабочие дни</legend>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {[
                "Понедельник",
                "Вторник",
                "Среда",
                "Четверг",
                "Пятница",
                "Суббота",
                "Воскресенье",
              ].map((name, i) => (
                <label key={name} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="days"
                    value={i + 1}
                    defaultChecked={days.includes(i + 1)}
                    className="accent-primary size-5 shrink-0"
                  />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              Обычно заказов в день
              <input
                className={field}
                name="daily"
                type="number"
                min={0}
                max={999}
                defaultValue={rules?.daily_slots ?? ""}
                placeholder="Без лимита"
              />
            </label>
            <label className="block text-sm font-bold">
              Заказов в неделю
              <input
                className={field}
                name="weekly"
                type="number"
                min={0}
                max={9999}
                defaultValue={rules?.weekly_slots ?? ""}
                placeholder="Без лимита"
              />
            </label>
          </div>
          <p className="text-sm">
            Неделя — с понедельника по воскресенье, включая дни соседнего месяца. Пустое поле — без
            лимита, 0 — не принимать новые заказы.
          </p>
          <label className="block text-sm font-bold">
            За сколько дней принимать заказ
            <input
              className={field}
              name="notice"
              type="number"
              required
              min={0}
              max={365}
              defaultValue={rules?.notice_days ?? 0}
            />
          </label>
          <p className="text-sm">
            0 — можно на сегодня, 1 — не раньше завтра. Срок считается по календарным дням города.
            Для сложного изделия отдельно проверьте время приготовления.
          </p>
          <button className={primary}>Сохранить расписание</button>
        </div>
      </WorkForm>
      <section className="border-border mt-6 space-y-4 border-t pt-5" aria-label="Отпуска">
        <h3 className="text-lg font-extrabold">Отпуск и перерывы</h3>
        <p className="text-sm">
          Обе даты входят в отпуск. Он закрывает приём даже при исключении на отдельный день.
          Занятые даты закрыть нельзя — принятые заказы сохраняются.
        </p>
        <WorkForm reset>
          <div className="space-y-3">
            <input type="hidden" name="op" value="vacation_create" />
            <label className="block text-sm font-bold">
              Начало отпуска
              <input className={field} type="date" name="from" min={today} required />
            </label>
            <label className="block text-sm font-bold">
              Последний день отпуска
              <input className={field} type="date" name="to" min={today} required />
            </label>
            <button className={primary}>Добавить отпуск</button>
          </div>
        </WorkForm>
        {!vacations.length && <p className="text-sm">Отпусков на этой странице нет.</p>}
        {vacations.slice(0, 10).map((vacation) => (
          <article key={vacation.id} className="border-border rounded-xl border p-3">
            <h4 className="mb-3 font-bold">
              {display(vacation.from_day)} — {display(vacation.to_day)}
            </h4>
            <WorkForm>
              <input type="hidden" name="op" value="vacation_cancel" />
              <input type="hidden" name="id" value={vacation.id} />
              <button className={quiet}>Отменить отпуск</button>
            </WorkForm>
          </article>
        ))}
        <nav className="flex flex-wrap gap-2" aria-label="Страницы отпусков">
          {page > 1 && (
            <Link className={quiet} href={href(page - 1)}>
              Предыдущие отпуска
            </Link>
          )}
          {vacations.length > 10 && (
            <Link className={quiet} href={href(page + 1)}>
              Следующие отпуска
            </Link>
          )}
        </nav>
      </section>
    </details>
  );
}
