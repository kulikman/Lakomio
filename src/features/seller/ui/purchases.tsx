import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { PurchaseRevision } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { priceUnit, purchaseQuote, quantityText, units } from "../lib/purchase";
import { rubles } from "../lib/practice-pricing";
import { PurchaseForm } from "./purchase-form";
import { panel, primary, quiet } from "./work-styles";

type Props = { today: string; zone: string; page: number; view?: string; receipt?: string };
const link = (purchases?: string, receipt?: string, page?: number) => ({
  query: { tab: "materials", purchases, receipt, page },
});
const dateText = (day: string) => day.split("-").reverse().join(".");
const category = (kind: PurchaseRevision["kind"]) =>
  kind === "ingredient" ? "Ингредиент" : "Упаковка";
function PurchaseLine({ r }: { r: PurchaseRevision }) {
  const quote = purchaseQuote(
    String(r.packs),
    String(r.pack_size100 / 100),
    r.pack_unit,
    String(r.amount_kopecks / 100)
  );
  if (!quote) throw new Error("Не удалось прочитать фасовку покупки.");
  return (
    <div className="space-y-1">
      <p>
        {dateText(r.bought_on)} · {category(r.kind)}
        {r.supplier && " · " + r.supplier}
      </p>
      <p>
        {r.packs} × {quantityText(r.pack_size100)} {units[r.pack_unit]} ={" "}
        {quantityText(r.quantity100)} {units[quote.unit]}
      </p>
      <p>
        {rubles(r.amount_kopecks)} за покупку · {rubles(quote.price)} за {priceUnit[quote.unit]}
      </p>
    </div>
  );
}
function Pager({
  page,
  more,
  view,
  receipt,
}: {
  page: number;
  more: boolean;
  view?: string;
  receipt?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {page > 1 && (
        <Link className={quiet} href={link(view, receipt, page - 1)}>
          Предыдущая страница
        </Link>
      )}
      {more && (
        <Link className={quiet} href={link(view, receipt, page + 1)}>
          Следующая страница
        </Link>
      )}
    </div>
  );
}
export async function Purchases({ today, zone, page, view, receipt }: Props) {
  const db = await createClient();
  const start = (page - 1) * 20;
  if (receipt) {
    if (!z.uuid().safeParse(receipt).success) notFound();
    const { data: latest, error } = await db
      .from("purchase_revisions")
      .select("*")
      .eq("receipt_id", receipt)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error("Не удалось открыть покупку.");
    if (!latest) notFound();
    if (view === "repeat")
      return (
        <section className="space-y-4">
          <Link className={quiet} href={link(undefined, receipt)}>
            ← К покупке
          </Link>
          <h2 className="text-2xl font-bold">Следующая покупка</h2>
          <p>Проверьте поставщика и фасовку. Введите количество и сумму новой покупки.</p>
          <PurchaseForm key={"repeat:" + receipt} today={today} template={latest} />
        </section>
      );
    if (view === "edit")
      return (
        <section className="space-y-4">
          <Link className={quiet} href={link(undefined, receipt)}>
            ← К покупке
          </Link>
          <h2 className="text-2xl font-bold">Исправить покупку</h2>
          <p>
            Проверьте данные целиком. Остаток пересчитается, а прежняя запись сохранится в истории.
          </p>
          <PurchaseForm key={receipt + ":" + latest.version} today={today} old={latest} />
        </section>
      );
    const versions = await db
      .from("purchase_revisions")
      .select("*")
      .eq("receipt_id", receipt)
      .order("version", { ascending: false })
      .range(start, start + 20);
    if (versions.error) throw new Error("Не удалось загрузить историю закупки.");
    return (
      <section className="space-y-4">
        <Link className={quiet} href={link("journal")}>
          ← К журналу покупок
        </Link>
        <h2 className="text-2xl font-bold wrap-anywhere">{latest.name}</h2>
        <div className={panel + " space-y-3 wrap-anywhere"}>
          <PurchaseLine r={latest} />
          <Link className={quiet} href={link("edit", receipt)}>
            Исправить покупку
          </Link>
        </div>
        <Link className={quiet} href={link("repeat", receipt)}>
          Записать следующую покупку этой позиции
        </Link>
        <Link className={quiet} href={link()}>
          Посмотреть остатки
        </Link>
        <h3 className="text-xl font-bold">История записи</h3>
        <ol className="space-y-3">
          {versions.data.slice(0, 20).map((r) => (
            <li key={r.version} className={panel + " space-y-2 wrap-anywhere"}>
              <h4 className="font-bold">
                {r.version === 1 ? "Покупка записана" : "Исправление"} · версия {r.version}
              </h4>
              <p className="text-muted-foreground text-sm">
                {new Date(r.recorded_at).toLocaleString("ru-RU", { timeZone: zone })} · время
                мастерской
              </p>
              <p>{r.name}</p>
              <PurchaseLine r={r} />
              {r.reason && <p>Причина: {r.reason}</p>}
            </li>
          ))}
        </ol>
        <Pager page={page} more={versions.data.length > 20} receipt={receipt} />
      </section>
    );
  }
  if (view === "new")
    return (
      <section className="space-y-4">
        <Link className={quiet} href={link()}>
          ← К остаткам
        </Link>
        <h2 className="text-2xl font-bold">Новая закупка</h2>
        <p>Запишите одну полученную позицию. Для повторной покупки используйте то же название.</p>
        <PurchaseForm today={today} />
      </section>
    );
  const journal = view === "journal";
  const common = (
    <>
      <h2 className="text-2xl font-bold">Закупки</h2>
      <div className="flex flex-wrap gap-2">
        <Link className={primary} href={link("new")}>
          Добавить покупку
        </Link>
        <Link className={quiet} aria-current={!journal ? "page" : undefined} href={link()}>
          Остатки
        </Link>
        <Link className={quiet} aria-current={journal ? "page" : undefined} href={link("journal")}>
          Журнал покупок
        </Link>
      </div>
    </>
  );
  if (journal) {
    const list = await db
      .rpc("purchase_receipts", {})
      .order("bought_on", { ascending: false })
      .order("recorded_at", { ascending: false })
      .order("receipt_id")
      .range(start, start + 20);
    if (list.error) throw new Error("Не удалось получить журнал покупок.");
    return (
      <section className="space-y-4">
        {common}
        <h3 className="text-xl font-bold">Журнал покупок</h3>
        {!list.data.length && <p>Покупок на этой странице пока нет.</p>}
        {list.data.slice(0, 20).map((r) => (
          <article key={r.receipt_id} className={panel + " space-y-2 wrap-anywhere"}>
            <h4 className="font-bold">
              <Link className="underline" href={link(undefined, r.receipt_id)}>
                {r.name}
              </Link>
            </h4>
            <PurchaseLine r={r} />
            <Link className={quiet} href={link(undefined, r.receipt_id)}>
              Открыть запись
            </Link>
          </article>
        ))}
        <Pager page={page} more={list.data.length > 20} view={view} />
      </section>
    );
  }
  const stock = await db
    .rpc("purchase_stock", {})
    .order("name")
    .order("kind")
    .order("base_unit")
    .range(start, start + 20);
  if (stock.error) throw new Error("Не удалось получить остатки.");
  return (
    <section className="space-y-4">
      {common}
      <h3 className="text-xl font-bold">Остатки по закупкам</h3>
      <p>
        Здесь учтены записанные покупки с исправлениями. Расход на приготовление пока не вычитается.
      </p>
      {!stock.data.length && (
        <p className={panel}>Добавьте первую покупку, чтобы увидеть количество и среднюю цену.</p>
      )}
      {stock.data.slice(0, 20).map((r) => (
        <article
          key={JSON.stringify([r.kind, r.name, r.base_unit])}
          className={panel + " space-y-2 wrap-anywhere"}
        >
          <h4 className="font-bold">{r.name}</h4>
          <p>
            {category(r.kind)} · {quantityText(r.quantity100)} {units[r.base_unit]}
          </p>
          <p>
            Средняя цена: {rubles(r.unit_kopecks)} за {priceUnit[r.base_unit]}
          </p>
        </article>
      ))}
      <Pager page={page} more={stock.data.length > 20} />
    </section>
  );
}
