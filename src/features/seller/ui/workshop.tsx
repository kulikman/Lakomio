import { ShopSnapshotDetails } from "./shop-snapshot";
import type { ShopSnapshot } from "../lib/shop";
import { parsePageParam } from "@/lib/navigation/pagination";
import { ActionPanel } from "@/components/ui/action-panel";
import { SellerLaunch } from "./seller-launch";
import { Purchases } from "./purchases";
import { RecipePage } from "./recipe";
import { Customers } from "./customers";
import Link from "next/link";
import { formatKopecks } from "@/domain/catalog/money";
import { createClient } from "@/lib/supabase/server";
import type { WorkStatus } from "@/types/database";
import { getInbox } from "../lib/repository";
import { monthGrid, nextSteps, stageLabels } from "../lib/workshop";
import { Inventory } from "./inventory";
import { TaxGuideCard } from "./tax-guide";
import { ReceiptHelp } from "./receipt-help";
import type { TaxGuide } from "../lib/tax-guide";
import { Settings } from "./settings";
import { WorkForm } from "./work-form";
import { field, primary, quiet, panel } from "./work-styles";
import { z } from "zod";
import { notFound } from "next/navigation";
import { ManualOrderForm } from "./manual-order-form";
import { manualSources } from "../lib/manual-order";
import { Today } from "./today";
import { CalendarSettings } from "./calendar-settings";
import { RepeatOrder } from "./repeat-order";
import { bookingMessages } from "../lib/calendar";
import { RescheduleOrder } from "./reschedule-order";
import { reschedulableStages } from "@/domain/orders/status";
import { formatScheduleChange } from "@/domain/orders/history";
import { OrderMaterials } from "./order-materials";
import { OrderCosting } from "./order-costing";

type Params = {
  cost?: string;
  item?: string;
  snapshot?: string;
  page?: string | string[];
  day?: string;
  tab?: string;
  purchases?: string;
  from?: string;
  to?: string;
  received?: string;
  receipt?: string;
  month?: string;
  client?: string;
  q?: string;
  segment?: string;
  days?: string;
  clientPage?: string;
  kind?: string;
  contact?: string;
  recipe?: string;
  practice?: string;
  order?: string;
  taskOrder?: string;
  taskClient?: string;
  tasks?: string;
  repeat?: string;
  repeatClient?: string;
  vacationPage?: string | string[];
};
const verbs: Record<WorkStatus, string> = {
  request_submitted: "Новый запрос",
  clarification: "Уточнить детали",
  quoted: "Записать предложение",
  confirmed: "Подтвердить заказ",
  in_production: "Начать работу",
  ready: "Готов к выдаче",
  completed: "Отметить выдачу",
  cancelled: "Отменить заказ",
  declined: "Отклонить запрос",
};
const price = (amountKopecks: number) => formatKopecks({ amountKopecks, currency: "RUB" });
const display = (day: string) => day.split("-").reverse().join(".");
function Move({
  id,
  from,
  to,
  manual = false,
  calculated,
  version,
  snapshot,
}: {
  id: string;
  from: WorkStatus;
  to: WorkStatus;
  manual?: boolean;
  calculated: boolean;
  version: number;
  snapshot?: ShopSnapshot;
}) {
  const cancel = to === "cancelled" || to === "declined";
  const form = (
    <WorkForm>
      <input type="hidden" name="op" value="transition" />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="to" value={to} />
      {to === "quoted" && (
        <div className="mb-3 grid gap-3">
          <label>
            Цена, ₽
            <input
              className={field}
              name="price"
              inputMode="decimal"
              required
              defaultValue={snapshot ? snapshot.total / 100 : undefined}
            />
          </label>
          <label>
            Условия предложения
            <textarea
              aria-label="Условия предложения"
              className={field}
              name="note"
              maxLength={500}
              required
              defaultValue={
                snapshot
                  ? `${("items" in snapshot ? snapshot.items.map((item) => `${item.title} · ${item.filling} · ${item.quantity} ${item.unitCount === 1 ? "шт." : "упак."}`).join("; ") : `${snapshot.title} · ${snapshot.filling} · ${snapshot.weight} г`).slice(0, 360)}. ${snapshot.method === "delivery" ? "Доставка включена" : "Самовывоз"}. Упаковка включена. Точное время согласуем с клиентом.`
                  : undefined
              }
              placeholder="Состав, оформление, время и способ выдачи"
            />
          </label>
          <p className="text-sm">
            Передайте условия клиенту лично. Предложение сохранится в истории.
          </p>
        </div>
      )}
      {cancel && (
        <div className="mb-3 space-y-3">
          <p className="text-sm">
            {manual
              ? to === "cancelled"
                ? "Место в календаре освободится. Сообщите клиенту об отмене самостоятельно."
                : "Сообщите клиенту об отказе и причине."
              : to === "cancelled"
                ? "Место в календаре освободится. Покупатель увидит причину отмены."
                : "Покупатель увидит причину отказа."}
          </p>
          {calculated && to === "cancelled" && (
            <p className="text-sm">
              {from === "confirmed"
                ? "Резерв ингредиентов и упаковки освободится для других заказов."
                : "Уже записанный расход сохранится. Если расход ещё не записан, резерв останется за заказом до сверки."}
            </p>
          )}
          <label className="block">
            Причина
            <textarea className={field} name="note" maxLength={500} required />
          </label>
        </div>
      )}
      {to === "confirmed" && (
        <div className="mb-3 space-y-3">
          <p className="text-sm">
            Заказ займёт одно место в календаре на дату выдачи.{" "}
            {calculated &&
              "Доступные ингредиенты и упаковка перейдут в резерв. Недостачу можно посмотреть в карточке заказа."}
          </p>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="size-5 shrink-0" name="agreed" required />
            Клиент подтвердил дату, цену и условия вне платформы. Оплата здесь не проводится.
          </label>
        </div>
      )}
      <button className={cancel ? quiet : primary}>{verbs[to]}</button>
    </WorkForm>
  );
  return cancel || to === "quoted" || to === "confirmed" ? (
    <ActionPanel title={verbs[to]} danger={cancel}>
      {form}
    </ActionPanel>
  ) : (
    form
  );
}

async function Orders({
  seller,
  receiptHelp,
  page,
  day,
  customer,
  kind = "account",
  today,
  manualCustomer,
  order: orderId,
  clientQuery,
}: {
  seller: string;
  receiptHelp: boolean;
  page: number;
  day?: string;
  customer?: string;
  kind?: "account" | "external";
  today: string;
  manualCustomer?: { id: string; name: string };
  order?: string;
  clientQuery?: Pick<Params, "q" | "segment" | "days" | "clientPage">;
}) {
  if (orderId && !z.uuid().safeParse(orderId).success) notFound();
  const rows = await getInbox(seller, page, day, customer, kind, orderId);
  if (orderId && !rows.length) notFound();
  const shown = rows.slice(0, 20);
  const db = await createClient();
  const history = shown.length
    ? await db
        .from("order_events")
        .select(
          "id,inquiry_id,stage,price_kopecks,note,created_at,kind,previous_date,next_date,calculation_id"
        )
        .in(
          "inquiry_id",
          shown.map((r) => r.id)
        )
        .order("id", { ascending: false })
    : { data: [], error: null };
  if (history.error || !history.data) throw new Error("Не удалось получить историю");
  const events = history.data;
  const snapshots = shown.length
    ? await db
        .from("storefront_orders")
        .select("inquiry_id,snapshot")
        .in(
          "inquiry_id",
          shown.map((r) => r.id)
        )
    : { data: [], error: null };
  if (snapshots.error) throw new Error("Не удалось загрузить выбор покупателя");
  const snapshotById = new Map(
    (snapshots.data ?? []).map((row) => [row.inquiry_id, row.snapshot as ShopSnapshot])
  );
  const link = (n: number) => ({
    query: customer
      ? { ...clientQuery, tab: "clients", client: customer, kind, page: n }
      : day
        ? { tab: "calendar", month: day.slice(0, 7), day, page: n }
        : { tab: "orders", page: n },
  });
  return (
    <section className="mt-6 space-y-4">
      <h2 className="text-xl font-extrabold">
        {customer ? "История заказов" : day ? "Выдача " + display(day) : "Запросы и заказы"}
      </h2>
      {orderId && (
        <Link className={quiet} href={{ query: { tab: "today" } }}>
          ← Сегодня
        </Link>
      )}
      {!customer && !orderId && (
        <ManualOrderForm today={today} day={day} customer={manualCustomer} />
      )}
      {!shown.length && (
        <p className={panel}>Здесь пока нет запросов. Поделитесь ссылкой на витрину с клиентами.</p>
      )}
      {shown.map((order) => {
        const manual = order.customer_id === null;
        return (
          <article key={order.id} className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold">
                {display(order.event_date)}
                {order.event_time ? " · " + order.event_time.slice(0, 5) : ""}
                {order.portions ? " · Порций — " + order.portions : ""}
              </h3>
              <span className="bg-accent/15 rounded-full px-3 py-1 text-sm font-bold">
                {manual && order.stage === "request_submitted"
                  ? "Не подтверждён"
                  : manual && order.stage === "quoted"
                    ? "Цена записана"
                    : stageLabels[order.stage]}
              </span>
            </div>
            {!customer && (
              <Link
                className="mt-2 inline-block text-sm font-bold underline"
                href={{
                  query: {
                    tab: "clients",
                    client:
                      order.external_customer_id ?? order.customer_id ?? order.repeat_customer_id,
                    kind: order.external_customer_id ? "external" : "account",
                  },
                }}
              >
                Карточка клиента
              </Link>
            )}
            <p className="mt-2 text-sm wrap-anywhere">
              Источник:{" "}
              {order.repeat_of
                ? "Повтор заказа"
                : order.source && order.source !== "lakomio"
                  ? manualSources[order.source]
                  : "Lakomio"}
              {order.external_customers ? " · " + order.external_customers.name : ""}
            </p>
            <p className="my-4 wrap-anywhere whitespace-pre-line">{order.brief}</p>
            {snapshotById.has(order.id) && (
              <ShopSnapshotDetails snapshot={snapshotById.get(order.id)!} />
            )}
            {(order.calculation_id ||
              ["request_submitted", "clarification", "quoted"].includes(order.stage)) && (
              <Link className={quiet} href={{ query: { tab: "orders", cost: order.id } }}>
                {order.calculation_id ? "Расчёт заказа" : "Рассчитать цену"}
              </Link>
            )}
            {!order.calculation_id && order.price_kopecks && (
              <p className="text-muted-foreground my-2 text-sm">
                Цена без расчёта. Чтобы проверить себестоимость и скидку, добавьте рецепт до
                подтверждения.
              </p>
            )}
            <Link className={quiet} href={{ query: { tab: "today", taskOrder: order.id } }}>
              Добавить дело
            </Link>
            {order.stage === "completed" && (
              <Link className={quiet} href={{ query: { tab: "orders", repeat: order.id } }}>
                Повторить заказ
              </Link>
            )}
            {order.repeat_of && (
              <Link className={quiet} href={{ query: { tab: "orders", order: order.repeat_of } }}>
                Исходный заказ
              </Link>
            )}
            {order.budget_rub && <p>Бюджет до {order.budget_rub.toLocaleString("ru-RU")} ₽</p>}
            {order.price_kopecks && (
              <div className="bg-muted mt-3 rounded-xl p-3">
                <strong>
                  {manual ? "Цена" : "Предложение"} · {price(order.price_kopecks)}
                </strong>
                {(!manual || order.terms !== order.brief) && (
                  <p className="wrap-anywhere whitespace-pre-line">{order.terms}</p>
                )}
              </div>
            )}
            {orderId ? (
              <OrderMaterials
                id={order.id}
                stage={order.stage}
                calculated={!!order.calculation_id}
                started={events.some(
                  (e) => e.inquiry_id === order.id && e.stage === "in_production"
                )}
              />
            ) : (
              order.calculation_id && (
                <Link className={quiet} href={{ query: { tab: "orders", order: order.id } }}>
                  Потребность по рецепту
                </Link>
              )
            )}
            {(order.external_customer_id ? order.external_customers?.phone : order.phone) && (
              <a
                className="text-primary my-4 inline-block font-bold underline"
                href={
                  "tel:" +
                  (order.external_customer_id ? order.external_customers?.phone : order.phone)
                }
              >
                Позвонить{" "}
                {order.external_customer_id ? order.external_customers?.phone : order.phone}
              </a>
            )}
            {order.external_customers?.contact && (
              <p className="my-3 text-sm wrap-anywhere">
                Контакт: {order.external_customers.contact}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {reschedulableStages.includes(order.stage) && (
                <RescheduleOrder
                  key={order.work_version ?? 1}
                  id={order.id}
                  version={order.work_version ?? 1}
                  date={order.event_date}
                  time={order.event_time}
                  today={today}
                />
              )}
              {nextSteps[order.stage]
                .filter((to) => to !== "quoted" || !order.calculation_id)
                .map((to) => (
                  <Move
                    key={order.stage + to}
                    id={order.id}
                    from={order.stage}
                    to={to}
                    manual={manual}
                    snapshot={snapshotById.get(order.id)}
                    calculated={!!order.calculation_id}
                    version={order.work_version ?? 1}
                  />
                ))}
            </div>
            {receiptHelp &&
              ["confirmed", "in_production", "ready", "completed"].includes(order.stage) && (
                <ReceiptHelp brief={order.brief} />
              )}
            <details className="border-accent/25 mt-4 border-t pt-3 text-sm">
              <summary className="cursor-pointer font-bold">История заказа</summary>
              <ol className="mt-2 space-y-3">
                {events
                  .filter((e) => e.inquiry_id === order.id)
                  .map((e) => (
                    <li key={e.id} className="wrap-anywhere">
                      {e.calculation_id && (
                        <Link
                          className="mr-2 inline-flex min-h-11 items-center underline"
                          href={{
                            query: { tab: "orders", cost: order.id, snapshot: e.calculation_id },
                          }}
                        >
                          Снимок расчёта
                        </Link>
                      )}
                      <strong>
                        {e.kind === "reschedule"
                          ? "Дата перенесена"
                          : manual && e.stage === "quoted"
                            ? "Цена записана"
                            : stageLabels[e.stage]}
                      </strong>{" "}
                      ·{" "}
                      {new Date(e.created_at).toLocaleString("ru-RU", {
                        timeZone: "Europe/Moscow",
                      })}{" "}
                      мск
                      {e.stage === "quoted" && e.price_kopecks && " · " + price(e.price_kopecks)}
                      {formatScheduleChange(e) && (
                        <p className="mt-1 font-bold">{formatScheduleChange(e)}</p>
                      )}
                      <p>{e.note}</p>
                    </li>
                  ))}
                <li>
                  {manual ? "Заказ записан" : "Запрос получен"} ·{" "}
                  {new Date(order.created_at).toLocaleString("ru-RU", {
                    timeZone: "Europe/Moscow",
                  })}{" "}
                  мск
                </li>
              </ol>
            </details>
          </article>
        );
      })}
      <nav className="flex gap-4 font-bold" aria-label="Страницы заказов">
        {page > 1 && <Link href={link(page - 1)}>Назад</Link>}
        {rows.length > 20 && <Link href={link(page + 1)}>Далее</Link>}
      </nav>
    </section>
  );
}

async function Calendar({
  receiptHelp,
  seller,
  params,
  page,
  zone,
}: {
  seller: string;
  receiptHelp: boolean;
  params: Params;
  page: number;
  zone: string;
}) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date());
  const grid = monthGrid(params.month, today);
  const db = await createClient();
  const { data: days, error } = await db.rpc("workshop_month", { p_day: grid.month + "-01" });
  if (error || !days.length) throw new Error("Не удалось загрузить календарь");
  const selected =
    days.find((d) => d.day === params.day) ?? days.find((d) => d.day === today) ?? days[0];
  if (!selected) throw new Error("Нет данных на выбранную дату");
  const link = (month: string, day?: string) => ({ query: { tab: "calendar", month, day } });
  return (
    <>
      <div className="mb-4">
        <CalendarSettings
          seller={seller}
          today={today}
          zone={zone}
          page={parsePageParam(params.vacationPage)}
          month={grid.month}
          day={selected.day}
        />
      </div>
      <section className={panel}>
        <nav className="flex items-center justify-between gap-1" aria-label="Месяц календаря">
          <Link className={quiet} aria-label="Предыдущий месяц" href={link(grid.prev)}>
            ←
          </Link>
          <h2 className="text-lg font-extrabold capitalize">{grid.title}</h2>
          <Link className={quiet} aria-label="Следующий месяц" href={link(grid.next)}>
            →
          </Link>
        </nav>
        <div className="mt-5 grid grid-cols-7 gap-1 text-center text-xs">
          {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
            <span className="pb-2 font-bold" key={d}>
              {d}
            </span>
          ))}
          {days.map((d, i) => {
            const active = d.day === selected.day;
            const full =
              (d.slots !== null && d.used >= d.slots) ||
              ["closed", "too_soon", "week_full"].includes(d.availability);
            const tone = active
              ? "bg-foreground text-background"
              : full
                ? "bg-destructive/15 text-destructive"
                : d.used
                  ? "bg-warning/15"
                  : "bg-muted";
            return (
              <Link
                key={d.day}
                href={link(grid.month, d.day)}
                scroll={false}
                aria-current={active ? "date" : undefined}
                aria-label={
                  display(d.day) +
                  ", заказов " +
                  d.used +
                  ", лимит " +
                  (d.slots ?? "не задан") +
                  ", запросов " +
                  d.requests
                }
                style={i === 0 ? { gridColumnStart: grid.offset + 1 } : undefined}
                className={"flex min-h-16 flex-col justify-center rounded-xl py-1 " + tone}
              >
                <strong className={d.day === today ? "text-base underline" : "text-base"}>
                  {i + 1}
                </strong>
                <span>
                  {d.availability === "week_full"
                    ? "нед."
                    : d.availability === "too_soon"
                      ? "срок"
                      : d.slots === 0
                        ? "закр."
                        : d.used + "/" + (d.slots ?? "∞")}
                </span>
                <span className="min-h-4">{d.requests ? "+" + d.requests : ""}</span>
              </Link>
            );
          })}
        </div>
        <p className="mt-3 text-xs leading-5">
          Заказы / лимит · ∞ без лимита · + новые и несогласованные запросы. Розовым отмечены
          закрытые и заполненные дни. «нед.» — заполнена неделя, «срок» — слишком рано для нового
          заказа.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold">
            {display(selected.day)} · занято {selected.used} · запросов {selected.requests}
          </h3>
          <Link className="text-sm font-bold underline" href={link(today.slice(0, 7), today)}>
            Сегодня
          </Link>
        </div>
        <p className="mt-3 text-sm">
          За неделю Пн–Вс занято {selected.week_used ?? 0} / {selected.week_slots ?? "без лимита"}.
        </p>
        {selected.availability && selected.availability !== "open" && (
          <p className="my-2 text-sm">{bookingMessages[selected.availability]}</p>
        )}
        {selected.day >= today && (
          <WorkForm key={selected.day + ":" + (selected.override_version ?? 0)} className="mt-3">
            <input type="hidden" name="op" value="capacity" />
            <input type="hidden" name="day" value={selected.day} />
            <input type="hidden" name="version" value={selected.override_version ?? 0} />
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm font-bold">
                Заказов в день
                <input
                  className={field}
                  name="slots"
                  type="number"
                  min={selected.used}
                  max={999}
                  defaultValue={selected.override_slots ?? ""}
                  placeholder="Без лимита"
                />
              </label>
              <button className={primary}>Сохранить лимит</button>
            </div>
            <p className="mt-2 text-sm">
              Исключение только для этой даты: 0 — выходной, пусто — вернуть общее расписание.
              Отпуск и недельный лимит остаются в силе. Выданные заказы учитываются в загрузке.
            </p>
          </WorkForm>
        )}
      </section>
      <Orders
        receiptHelp={receiptHelp}
        seller={seller}
        page={page}
        day={selected.day}
        today={today}
      />
    </>
  );
}

export async function Workshop({
  guide,
  seller,
  slug,
  name,
  about,
  zone,
  params,
}: {
  guide: TaxGuide | null;
  seller: string;
  slug: string;
  name: string;
  about: string | null;
  zone: string;
  params: Params;
}) {
  let start = params.tab === "start";
  if (
    !params.tab &&
    !params.order &&
    !params.cost &&
    !params.repeat &&
    !params.repeatClient &&
    !params.contact
  ) {
    const db = await createClient();
    const previous = await db.from("inquiries").select("id").eq("seller_id", seller).limit(1);
    if (previous.error) throw new Error("Не удалось открыть кабинет.");
    start = previous.data.length === 0;
  }
  const tab = start
    ? "start"
    : params.tab === "materials" ||
        params.tab === "today" ||
        params.tab === "clients" ||
        params.tab === "items" ||
        params.tab === "calendar" ||
        params.tab === "settings"
      ? params.tab
      : "orders";
  const receiptHelp = guide?.tax_status === "npd" || guide?.tax_status === "ip_npd";
  const page = parsePageParam(params.page);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date());
  const kind = params.kind === "external" ? "external" : "account";
  let manualCustomer: { id: string; name: string } | undefined;
  if (params.contact && tab === "orders") {
    if (!z.uuid().safeParse(params.contact).success) notFound();
    const db = await createClient();
    const { data: contact, error } = await db
      .rpc("my_customers", {})
      .eq("customer_kind", "external")
      .eq("customer_id", params.contact)
      .maybeSingle();
    if (error) throw new Error("Не удалось загрузить клиента.");
    if (!contact) notFound();
    manualCustomer = { id: contact.customer_id, name: contact.name };
  }
  let newRequests = 0;
  try {
    const db = await createClient();
    const { count } = await db
      .from("inquiries")
      .select("id", { count: "exact", head: true })
      .eq("seller_id", seller)
      .eq("stage", "request_submitted");
    newRequests = count ?? 0;
  } catch {
    newRequests = 0;
  }
  return (
    <div className="text-foreground mt-4">
      <Link className="text-primary font-bold underline" href={`/catalog/${slug}`}>
        Открыть витрину ↗
      </Link>
      <nav className="my-6 flex flex-wrap gap-2" aria-label="Кабинет кондитера">
        {Object.entries({
          start: "Первые шаги",
          today: "Сегодня",
          orders: "Заказы",
          calendar: "Календарь",
          items: "Изделия",
          materials: "Закупки",
          clients: "Клиенты",
          settings: "Настройки",
        }).map(([id, label]) => (
          <Link
            aria-current={tab === id ? "page" : undefined}
            key={id}
            href={{ query: { tab: id } }}
            className={tab === id ? primary : quiet}
          >
            {label}
            {id === "orders" && newRequests > 0 ? (
              <span
                className="bg-primary text-primary-foreground ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs"
                aria-label={`Новых запросов: ${newRequests}`}
              >
                {newRequests}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
      {(tab === "start" || tab === "orders" || tab === "settings") && (
        <TaxGuideCard guide={guide} settings={tab === "settings"} />
      )}
      {tab === "start" ? (
        <SellerLaunch seller={seller} slug={slug} name={name} about={about} today={today} />
      ) : tab === "materials" ? (
        <Purchases
          today={today}
          zone={zone}
          page={page}
          from={params.from}
          to={params.to}
          received={params.received}
          view={params.purchases}
          receipt={params.receipt}
        />
      ) : tab === "today" ? (
        <Today
          seller={seller}
          zone={zone}
          page={page}
          done={params.tasks === "done"}
          order={params.taskOrder}
          client={params.taskClient}
          kind={kind}
        />
      ) : tab === "settings" ? (
        <Settings />
      ) : tab === "clients" ? (
        <Customers
          q={params.q}
          segment={params.segment}
          days={params.days}
          returnPage={parsePageParam(params.clientPage)}
          zone={zone}
          page={page}
          customer={params.client}
          kind={kind}
          history={
            params.client ? (
              <Orders
                receiptHelp={receiptHelp}
                seller={seller}
                page={page}
                clientQuery={{
                  q: params.q,
                  segment: params.segment,
                  days: params.days,
                  clientPage: params.clientPage,
                }}
                customer={params.client}
                kind={kind}
                today={today}
              />
            ) : null
          }
        />
      ) : tab === "items" ? (
        params.recipe ? (
          <RecipePage id={params.recipe} page={page} practice={params.practice === "price"} />
        ) : (
          <Inventory page={page} />
        )
      ) : tab === "calendar" ? (
        <Calendar
          receiptHelp={receiptHelp}
          seller={seller}
          page={page}
          params={params}
          zone={zone}
        />
      ) : params.cost ? (
        <OrderCosting
          id={params.cost}
          seller={seller}
          item={params.item}
          snapshot={params.snapshot}
          page={page}
        />
      ) : params.repeat || params.repeatClient ? (
        <RepeatOrder
          seller={seller}
          slug={slug}
          today={today}
          source={params.repeat}
          client={params.repeatClient}
          kind={kind}
        />
      ) : (
        <Orders
          receiptHelp={receiptHelp}
          seller={seller}
          page={page}
          today={today}
          manualCustomer={manualCustomer}
          order={params.order}
        />
      )}
    </div>
  );
}
