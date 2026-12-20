import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { emptyRecipe, recipeSchema } from "../lib/recipe";
import { RecipeEditor } from "./recipe-editor";

export async function RecipePage({ id, page }: { id: string; page: number }) {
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
      <RecipeEditor
        key={id}
        item={id}
        title={item.data.title}
        weight={item.data.weight_grams}
        initial={parsed.data ?? emptyRecipe}
        approved={approved}
        editable={item.data.status === "draft"}
      />
    </section>
  );
}
