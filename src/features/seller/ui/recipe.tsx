import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { emptyRecipe, recipeSchema } from "../lib/recipe";
import { RecipeEditor } from "./recipe-editor";
import { PracticePricing } from "./practice-pricing";

export async function RecipePage({
  id,
  page,
  practice,
}: {
  id: string;
  page: number;
  practice: boolean;
}) {
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createClient();
  const [item, saved] = await Promise.all([
    db.rpc("my_items", {}).eq("id", id).maybeSingle(),
    db.rpc("my_recipe", { p_item: id }),
  ]);
  if (item.error || saved.error) throw new Error("Не удалось загрузить рецептуру");
  if (!item.data) notFound();
  const parsed = recipeSchema.safeParse(saved.data);
  if (saved.data !== null && !parsed.success)
    throw new Error("Проверьте данные сохранённой рецептуры");
  const approved = z.object({ confirmed: z.literal(true) }).safeParse(saved.data).success;
  return (
    <section>
      <Link
        className="mb-5 inline-block font-bold underline"
        href={{ query: { tab: "items", page } }}
      >
        ← К изделиям
      </Link>
      {practice ? (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold">Цена и скидка на своём рецепте</h2>
          <p className="text-muted-foreground text-sm">
            Учебный расчёт виден только вам. Цена на витрине и рецептура сохраняют прежние значения.
          </p>
          <PracticePricing
            key={id}
            saved={{
              scope: "lakomio.first-order.v1.private." + item.data.seller_id + "." + id + ".",
              title: item.data.title,
              price: item.data.price_kopecks,
              weight: item.data.weight_grams,
              yieldGrams: parsed.data?.yieldGrams ?? "",
              extra: parsed.data?.extra ?? "",
              lines: (parsed.data?.lines ?? []).map(({ name, grams, rubKg }) => ({
                name,
                grams,
                rubKg,
              })),
            }}
          />
          <Link
            className="text-primary inline-flex min-h-11 items-center font-bold underline"
            href="/seller/school/pervyi-zakaz#finish"
          >
            К завершению практикума
          </Link>
        </section>
      ) : (
        <RecipeEditor
          key={id}
          item={id}
          title={item.data.title}
          weight={item.data.weight_grams}
          initial={parsed.data ?? emptyRecipe}
          approved={approved}
          editable={item.data.status === "draft"}
        />
      )}
    </section>
  );
}
