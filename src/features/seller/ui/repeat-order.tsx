import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { formatKopecks } from "@/domain/catalog/money";
import { BookingDate } from "./booking-date";
import { WorkForm } from "./work-form";
import { field, panel, primary, quiet } from "./work-styles";

export async function RepeatOrder({
  seller,
  slug,
  today,
  source,
  client,
  kind,
}: {
  seller: string;
  slug: string;
  today: string;
  source?: string;
  client?: string;
  kind: "account" | "external";
}) {
  if ((source && client) || (!source && !client) || !z.uuid().safeParse(source ?? client).success)
    notFound();
  const db = await createClient();
  const query = db
    .from("inquiries")
    .select(
      "id,customer_id,repeat_customer_id,external_customer_id,brief,portions,price_kopecks,event_date"
    )
    .eq("seller_id", seller)
    .eq("stage", "completed");
  if (source) query.eq("id", source);
  else if (kind === "external") query.eq("external_customer_id", client!);
  else query.or(`customer_id.eq.${client},repeat_customer_id.eq.${client}`);
  const { data: order, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить исходный заказ.");
  if (!order) notFound();
  const customerKind = order.external_customer_id ? "external" : "account";
  const customerId = order.external_customer_id ?? order.customer_id ?? order.repeat_customer_id;
  const { data: card, error: cardError } = await db
    .rpc("my_customers", {})
    .eq("customer_id", customerId!)
    .eq("customer_kind", customerKind)
    .maybeSingle();
  if (cardError) throw new Error("Не удалось загрузить клиента.");
  if (!card) notFound();
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">Повторить заказ</h2>
      <p className="text-sm">
        Новая запись останется неподтверждённой до согласования. Оплаты, согласия и задачи прежнего
        заказа не переносятся. Клиенту автоматически ничего не отправится.
      </p>
      <Link className={quiet} href={{ query: { tab: "orders", order: order.id } }}>
        Исходный заказ
      </Link>
      <div className={panel}>
        <p className="font-bold wrap-anywhere">
          Клиент: {card.name || card.phone || "Клиент Lakomio"}
        </p>
        <p className="my-3 text-sm">
          Выдан {order.event_date.split("-").reverse().join(".")}
          {order.price_kopecks
            ? " · Прежняя цена: " +
              formatKopecks({ amountKopecks: order.price_kopecks, currency: "RUB" })
            : ""}
        </p>
        <p className="mb-4 text-sm">
          Перепроверьте стоимость ингредиентов, упаковки, своей работы и доставки. Прежняя цена
          показана для справки.
        </p>
        <WorkForm reset>
          <div className="space-y-4">
            <input type="hidden" name="op" value="repeat_order" />
            <input type="hidden" name="source" value={order.id} />
            <div>
              <label htmlFor="repeat-brief" className="block text-sm font-bold">
                Что приготовить
              </label>
              <textarea
                id="repeat-brief"
                className={field}
                name="brief"
                rows={4}
                minLength={3}
                maxLength={1000}
                defaultValue={order.brief}
                required
              />
            </div>
            <BookingDate slug={slug} today={today} label="Новая дата выдачи" />
            <label className="block text-sm font-bold">
              Новое время выдачи (необязательно)
              <input className={field} type="time" name="eventTime" />
            </label>
            <label className="block text-sm font-bold">
              Порций (если известно)
              <input
                className={field}
                type="number"
                name="portions"
                min={1}
                max={1000}
                defaultValue={order.portions ?? ""}
              />
            </label>
            <label className="block text-sm font-bold">
              Новая цена, ₽
              <input
                className={field}
                name="price"
                inputMode="decimal"
                required
                placeholder="Укажите актуальную цену"
              />
            </label>
            <label className="block text-sm font-bold">
              Условия нового заказа
              <textarea
                className={field}
                name="terms"
                rows={3}
                minLength={3}
                maxLength={500}
                required
                placeholder="Срок, оформление, получение и другие новые договорённости"
              />
            </label>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input
                className="accent-primary size-5 shrink-0"
                type="checkbox"
                name="checked"
                required
              />
              Заново проверил получателя, состав и ограничения, оформление, доставку и цену.
              Согласование этого заказа проведу отдельно.
            </label>
            <button className={primary}>Записать повтор</button>
          </div>
        </WorkForm>
      </div>
    </section>
  );
}
