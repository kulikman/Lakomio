import { Composition } from "@/components/composition";
import { formatKopecks } from "@/domain/catalog/money";
import { portionCount, type ShopSnapshot } from "../lib/shop";
import { getShopSnapshot } from "../lib/shop-repository";

export async function ShopOrderSnapshot({ order }: { order: string }) {
  const snapshot = await getShopSnapshot(order);
  if (!snapshot) return null;
  return <ShopSnapshotDetails snapshot={snapshot} />;
}
export function ShopSnapshotDetails({ snapshot }: { snapshot: ShopSnapshot }) {
  const money = (value: number) => formatKopecks({ amountKopecks: value, currency: "RUB" });
  const items =
    "items" in snapshot
      ? snapshot.items
      : [{ ...snapshot, quantity: 1, lineTotal: snapshot.productPrice }];
  return (
    <section className="border-border bg-card mt-4 rounded-2xl border p-4">
      <h3 className="text-lg font-bold">Выбор покупателя с витрины</h3>
      <ul className="mt-2 space-y-3">
        {items.map((item, index) => (
          <li key={index}>
            {item.title} · {item.filling} · {item.weight} г · {portionCount(item.portions)}
            {"unitCount" in item && item.unitCount ? <> · {item.unitCount} шт. в варианте</> : null}
            {"items" in snapshot && (
              <>
                {" "}
                · {item.quantity} {"unitCount" in item && item.unitCount === 1 ? "шт." : "упак."} ×{" "}
                {money(item.lineTotal / item.quantity)} = {money(item.lineTotal)}
              </>
            )}
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt>{"items" in snapshot ? "Изделия с упаковкой" : "Изделие с упаковкой"}</dt>
          <dd>{money(snapshot.productPrice)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Доставка</dt>
          <dd>{money(snapshot.deliveryFee)}</dd>
        </div>
        <div className="flex justify-between gap-3 font-bold">
          <dt>Итого при отправке</dt>
          <dd>{money(snapshot.total)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm">
        {snapshot.method === "delivery" ? "Доставка" : "Самовывоз"}: {snapshot.location}
        {"carrier" in snapshot &&
          snapshot.method === "delivery" &&
          snapshot.carrier === "yandex_go" &&
          " · Яндекс Go. Курьера организует кондитер после подтверждения."}
      </p>
      <p className="mt-2 text-xs">
        Дата при отправке: {snapshot.date.split("-").reverse().join(".")}. Текущая дата — в карточке
        заказа. Это сохранённый выбор; итоговые изменения согласуйте с кондитером.
      </p>
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm underline">
          Состав и КБЖУ на момент заказа
        </summary>
        {items.map((item, index) => (
          <div key={index} className="mt-3">
            {"items" in snapshot && (
              <h4 className="font-semibold">
                {item.title} · {item.filling}
              </h4>
            )}
            <Composition label={item.label} />
          </div>
        ))}
      </details>
    </section>
  );
}
