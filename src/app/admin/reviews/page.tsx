import Link from "next/link";
import { requireRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { ReviewMedia, type ReviewMediaItem } from "@/components/review-media";
import { ActionForm, moderateReview, parseAdminPage } from "@/features/admin";
export const metadata = { title: "Отзывы" };
type Row = {
  id: string;
  stars: number;
  body: string;
  status: string;
  created_at: string;
  moderation_reason: string | null;
  display_name: string;
  slug: string;
  media: ReviewMediaItem[];
};
export default async function ReviewModeration({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireRole(["moderator", "admin"]);
  const page = parseAdminPage((await searchParams).page);
  const db = await createClient();
  const { data, error } = await db.rpc("admin_shop_reviews", { p_page: page });
  if (error) throw new Error("Не удалось загрузить отзывы");
  const rows = data as Row[];
  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-bold">Отзывы покупателей</h1>
      <p className="text-muted-foreground text-sm">
        Скрывайте персональные данные, спам и недопустимые материалы с обязательной причиной.
        Отрицательная оценка сама по себе не является причиной скрытия. Телефоны, адреса и
        идентификаторы покупателей здесь не передаются.
      </p>
      {!rows.length && <p>Пока нет опубликованных отзывов.</p>}
      {rows.slice(0, 20).map((row) => (
        <article key={row.id} className="border-border bg-card rounded-2xl border p-4">
          <p className="font-bold">
            ★ {row.stars} ·{" "}
            <Link href={`/catalog/${row.slug}`} className="underline">
              {row.display_name}
            </Link>{" "}
            · {row.status === "hidden" ? "Скрыт" : "Опубликован"}
          </p>
          <p className="mt-3 wrap-anywhere whitespace-pre-line">{row.body}</p>
          <ReviewMedia media={row.media} />
          {row.moderation_reason && (
            <p className="mt-3 text-sm">Причина последнего решения: {row.moderation_reason}</p>
          )}
          <ActionForm
            action={moderateReview}
            submitLabel={row.status === "hidden" ? "Вернуть в витрину" : "Скрыть отзыв"}
            className="mt-4"
            danger={row.status !== "hidden"}
          >
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="from" value={row.status} />
            <input
              type="hidden"
              name="to"
              value={row.status === "hidden" ? "published" : "hidden"}
            />
            <label className="block">
              Причина решения
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={1000}
                className="border-input mt-2 block w-full min-w-0 rounded-xl border p-3"
              />
            </label>
          </ActionForm>
        </article>
      ))}
      <nav className="flex gap-4">
        {page > 1 && <Link href={{ query: { page: page - 1 } }}>Назад</Link>}
        {rows.length > 20 && <Link href={{ query: { page: page + 1 } }}>Далее</Link>}
      </nav>
    </section>
  );
}
