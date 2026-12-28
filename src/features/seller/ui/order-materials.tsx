import { createClient } from "@/lib/supabase/server";
import type { WorkStatus } from "@/types/database";
import { quantityText, units } from "../lib/purchase";

export async function OrderMaterials({
  id,
  stage,
  calculated,
  started,
}: {
  id: string;
  stage: WorkStatus;
  calculated: boolean;
  started: boolean;
}) {
  const cancelled = stage === "cancelled" || stage === "declined";
  const inKitchen = started || ["in_production", "ready", "completed"].includes(stage);
  const planning = !cancelled && !inKitchen;
  const db = await createClient();
  const balance =
    calculated && (planning || inKitchen)
      ? await db.rpc("order_material_needs", { p_order: id })
      : null;
  if (balance?.error) throw new Error("Не удалось получить потребность заказа");
  const rows = balance?.data ?? [];
  return (
    <section aria-label="Потребность по рецепту" className="bg-muted my-4 space-y-3 rounded-xl p-3">
      <h4 className="font-bold">Потребность по рецепту</h4>
      {!calculated ? (
        <p>Нужен расчёт заказа с рецептом, чтобы определить материалы.</p>
      ) : cancelled && !inKitchen ? (
        <p>Резерва по этому заказу нет. Материалы доступны для других заказов.</p>
      ) : (
        <>
          <p className="text-sm">
            {inKitchen
              ? "Зафиксировано к началу приготовления. Эта часть запаса остаётся за заказом."
              : stage === "confirmed"
                ? "Доступная часть запаса зарезервирована. Новые закупки пополняют резерв в порядке подтверждения заказов."
                : "Пока это прогноз. При подтверждении доступный запас будет зарезервирован за заказом."}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map((r) => {
              const quantity = (v: string) => `${quantityText(v)} ${units[r.base_unit]}`;
              return (
                <li
                  key={JSON.stringify([r.kind, r.name])}
                  className="bg-background min-w-0 space-y-1 rounded-lg p-3"
                >
                  <p className="text-muted-foreground text-sm">
                    {r.kind === "ingredient" ? "Ингредиент" : "Упаковка"}
                  </p>
                  <p className="font-bold wrap-anywhere">{r.name}</p>
                  <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 text-sm tabular-nums">
                    <dt>Нужно</dt>
                    <dd>{quantity(r.need100)}</dd>
                    {planning && (
                      <>
                        <dt>Свободно</dt>
                        <dd>{quantity(r.free100)}</dd>
                      </>
                    )}
                    {(stage === "confirmed" || inKitchen) && (
                      <>
                        <dt>{inKitchen ? "К началу работы" : "В резерве заказа"}</dt>
                        <dd>{inKitchen && !r.frozen_known ? "Нет записи" : quantity(r.held100)}</dd>
                      </>
                    )}
                    {planning && (
                      <>
                        <dt>Докупить</dt>
                        <dd className="font-bold">{quantity(r.buy100)}</dd>
                      </>
                    )}
                  </dl>
                  {planning && !r.stock_known && (
                    <p className="text-muted-foreground text-sm">
                      В закупках нет такой позиции в этой единице. Проверьте запас перед покупкой.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {!rows.some((r) => r.kind === "packaging") && (
            <p className="text-sm">Количество упаковки в снимке не указано.</p>
          )}
        </>
      )}
    </section>
  );
}
