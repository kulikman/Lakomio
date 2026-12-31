"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import type { AdminActionState } from "./lib/state";
export async function moderateReview(
  _previous: AdminActionState | null,
  form: FormData
): Promise<AdminActionState> {
  await requireRole(["moderator", "admin"]);
  const parsed = z
    .object({
      id: z.uuid(),
      from: z.enum(["published", "hidden"]),
      to: z.enum(["published", "hidden"]),
      reason: z.string().trim().min(3).max(1000),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Укажите причину от 3 до 1000 символов." };
  const db = await createClient();
  const p = parsed.data;
  const { data, error } = await db.rpc("admin_moderate_review", {
    p_id: p.id,
    p_from: p.from,
    p_to: p.to,
    p_reason: p.reason,
  });
  if (error || data !== "ok")
    return {
      ok: false,
      message:
        data === "stale" ? "Отзыв уже изменился. Обновите страницу." : "Не удалось изменить отзыв.",
    };
  revalidatePath("/admin/reviews");
  revalidatePath("/catalog/[slug]", "page");
  return {
    ok: true,
    message:
      p.to === "hidden"
        ? "Отзыв скрыт вместе с вложениями; рейтинг пересчитан."
        : "Отзыв возвращён в витрину.",
  };
}
