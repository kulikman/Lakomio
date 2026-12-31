import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { calculationSnapshotSchema } from "../lib/order-costing";
import { recipeSchema } from "../lib/recipe";
import { CostSummary, OrderCalculator } from "./order-calculator";
import { panel, quiet } from "./work-styles";

export async function OrderCosting({
  id,
  seller,
  item,
  snapshot,
  page,
}: {
  id: string;
  seller: string;
  item?: string;
  snapshot?: string;
  page: number;
}) {
  if (
    [id, item, snapshot].some((value) => value !== undefined && !z.uuid().safeParse(value).success)
  )
    notFound();
  const db = await createClient();
  const { data: order, error } = await db
    .from("inquiries")
    .select("id,stage,brief,terms,price_kopecks,work_version,calculation_id")
    .eq("id", id)
    .eq("seller_id", seller)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить заказ");
  if (!order) notFound();
  const editable =
    !snapshot && ["request_submitted", "clarification", "quoted"].includes(order.stage);
  const savedId = snapshot ?? order.calculation_id;
  const saved = savedId
    ? await db
        .from("order_calculations")
        .select("id,product_id,snapshot,note,created_at")
        .eq("id", savedId)
        .eq("inquiry_id", id)
        .eq("seller_id", seller)
        .maybeSingle()
    : null;
  if (saved?.error) throw new Error("Не удалось загрузить снимок расчёта");
  if (savedId && !saved?.data) notFound();
  const stored = saved?.data ? calculationSnapshotSchema.parse(saved.data.snapshot) : null;
  const chosen = item ?? (editable ? (saved?.data?.product_id ?? undefined) : undefined);
  const product = chosen ? await db.rpc("my_items", {}).eq("id", chosen).maybeSingle() : null;
  if (product?.error) throw new Error("Не удалось загрузить изделие");
  if (chosen && !product?.data) notFound();
  const packages =
    chosen && editable
      ? await db.rpc("purchase_stock", {}).eq("kind", "packaging").order("name").limit(50)
      : null;
  if (packages?.error) throw new Error("Не удалось загрузить названия упаковки");
  const raw = chosen ? await db.rpc("my_recipe", { p_item: chosen }) : null;
  if (raw?.error) throw new Error("Не удалось загрузить рецепт");
  const recipe = recipeSchema.safeParse(raw?.data);
  const list = editable
    ? await db.rpc("costing_recipes", {}).range((page - 1) * 20, page * 20)
    : null;
  if (list?.error) throw new Error("Не удалось загрузить рецепты");
  return (
    <section className="space-y-5">
      <Link className={quiet} href={{ query: { tab: "orders", order: id } }}>
        ← К заказу
      </Link>
      <h2 className="text-2xl font-bold">Рецепт и цена заказа</h2>
      <p className="wrap-anywhere">{order.brief}</p>
      {stored && saved?.data && (
        <section className="space-y-3" aria-label="Сохранённый расчёт">
          <h3 className="text-xl font-bold wrap-anywhere">
            {stored.title} · {(stored.result.weight / 100).toLocaleString("ru-RU")} г
          </h3>
          <p className="text-sm">
            Снимок от{" "}
            {new Date(saved.data.created_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" })}{" "}
            мск. Сохранены прежние рецепт и закупочные цены. Изменения изделия не переписывают этот
            расчёт.
          </p>
          <CostSummary value={stored.result} />
          {!!stored.input.packagingLines?.length && (
            <ul aria-label="Упаковка в снимке" className="space-y-1">
              {stored.input.packagingLines.map((row, i) => (
                <li key={i} className="wrap-anywhere">
                  {row.name} · {row.pieces} шт.
                </li>
              ))}
            </ul>
          )}
          <p className="wrap-anywhere whitespace-pre-line">{saved.data.note}</p>
          <details className={panel}>
            <summary className="cursor-pointer font-bold">Исходный рецепт и ставки</summary>
            <p className="mt-3">
              Выход партии: {stored.recipe.yieldGrams} г. Труд: {stored.input.hours} ч ×{" "}
              {stored.input.hourly} ₽/ч.
            </p>
            <ul className="my-3 space-y-2">
              {stored.recipe.lines.map((line, i) => (
                <li key={i} className="wrap-anywhere">
                  {line.name}: {line.grams} г · {line.rubKg} ₽/кг
                </li>
              ))}
            </ul>
            <p className="wrap-anywhere whitespace-pre-line">{stored.recipe.method}</p>
          </details>
        </section>
      )}
      {editable ? (
        <>
          <h3 className="text-xl font-bold wrap-anywhere">
            {stored ? "Новое предложение" : "Выберите рецепт"}
          </h3>
          <p className="text-sm">
            Рецепт виден только вам. Клиент получит итоговую цену и условия. Выбор рецепта не меняет
            заказ до сохранения.
          </p>
          {!list?.data?.length && (
            <p className={panel}>
              Сначала сохраните рецепт в разделе «Изделия» → «Рецептура и этикетка».
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {list?.data?.slice(0, 20).map((r) => (
              <Link
                key={r.id}
                className={quiet + " h-auto max-w-full text-left wrap-anywhere whitespace-normal"}
                aria-current={chosen === r.id ? "true" : undefined}
                href={{ query: { tab: "orders", cost: id, item: r.id, page } }}
              >
                {r.title}
              </Link>
            ))}
          </div>
          <div className="flex gap-3">
            {page > 1 && (
              <Link
                className={quiet}
                href={{ query: { tab: "orders", cost: id, item: chosen, page: page - 1 } }}
              >
                Предыдущие рецепты
              </Link>
            )}
            {(list?.data?.length ?? 0) > 20 && (
              <Link
                className={quiet}
                href={{ query: { tab: "orders", cost: id, item: chosen, page: page + 1 } }}
              >
                Следующие рецепты
              </Link>
            )}
          </div>
          <Link
            className="inline-flex min-h-11 items-center underline"
            href={{ query: { tab: "items" } }}
          >
            К изделиям и рецептам
          </Link>
          {chosen &&
            product?.data &&
            (recipe.success &&
            recipe.data.lines.length &&
            recipe.data.lines.every((r) => r.rubKg !== "") &&
            product.data.status !== "archived" ? (
              <OrderCalculator
                key={id + chosen}
                id={id}
                version={order.work_version}
                item={chosen}
                title={product.data.title}
                recipe={recipe.data}
                rawRecipe={raw!.data}
                weight={
                  stored?.input.weight ??
                  String(product.data.weight_grams ?? recipe.data.yieldGrams)
                }
                base={String((order.price_kopecks ?? product.data.price_kopecks) / 100)}
                note={order.terms ?? ""}
                packagingNames={(packages?.data ?? []).map((row) => row.name)}
                initial={chosen === saved?.data?.product_id ? stored?.input : undefined}
              />
            ) : (
              <p role="alert" className={panel}>
                Для расчёта нужны ингредиенты, выход готовой партии и цена каждого ингредиента.
                Проверьте рецептуру; архивное изделие использовать нельзя.
              </p>
            ))}
        </>
      ) : !stored ? (
        <p className={panel}>
          В этом заказе расчёт не сохранялся. Изменять цену после подтверждения нельзя.
        </p>
      ) : null}
    </section>
  );
}
