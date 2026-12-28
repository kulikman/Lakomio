import { WorkForm } from "./work-form";
import { primary } from "./work-styles";
import { ConsumptionFields } from "./material-count-fields";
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
  const [balance, consumption] = await Promise.all([
    calculated && (planning || inKitchen) ? db.rpc("order_material_needs", { p_order: id }) : null,
    calculated && inKitchen
      ? db
          .from("material_movements")
          .select("kind,name,base_unit,used100,loss100")
          .eq("inquiry_id", id)
          .order("id")
      : null,
  ]);
  if (balance?.error || consumption?.error) throw new Error("Не удалось получить материалы заказа");
  const rows = balance?.data ?? [];
  const posted = consumption?.data ?? [];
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
            {posted.length
              ? "Списание учтено на складе. Неиспользованная часть резерва освободилась."
              : inKitchen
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
                      На складе нет такой позиции в этой единице. Проверьте запас перед покупкой.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {posted.length > 0 ? (
            <section aria-label="Фактический расход" className="space-y-2">
              <h5 className="font-bold">Фактический расход записан</h5>
              {posted.map((r) => (
                <div key={JSON.stringify([r.kind, r.name])} className="text-sm wrap-anywhere">
                  <p className="font-bold">{r.name}</p>
                  <p>
                    На изделие {quantityText(r.used100)} {units[r.base_unit]} · потери{" "}
                    {quantityText(r.loss100)} {units[r.base_unit]}
                  </p>
                </div>
              ))}
            </section>
          ) : (
            inKitchen &&
            rows.length > 0 && (
              <details>
                <summary className="cursor-pointer py-2 font-bold">Списать по рецепту</summary>
                <WorkForm clearErrorOnEdit>
                  <div className="space-y-4">
                    <input type="hidden" name="op" value="material_use" />
                    <input type="hidden" name="id" value={id} />
                    <p className="text-sm">
                      Укажите, сколько ушло в изделие и сколько потеряли. Если позицию не
                      использовали, введите 0. После сохранения остатки обновятся, а лишний резерв
                      освободится.
                    </p>
                    {rows.map((r) => (
                      <ConsumptionFields
                        key={JSON.stringify([r.kind, r.name])}
                        name={r.name}
                        kind={r.kind}
                        unit={r.base_unit}
                        need100={r.need100}
                      />
                    ))}
                    <button className={primary}>Записать фактический расход</button>
                  </div>
                </WorkForm>
              </details>
            )
          )}
          {!rows.some((r) => r.kind === "packaging") && (
            <p className="text-sm">Количество упаковки в снимке не указано.</p>
          )}
        </>
      )}
    </section>
  );
}
