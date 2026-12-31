import { reviewCount } from "../lib/shop";
import Link from "next/link";
import { ReviewMedia } from "@/components/review-media";
import type { ShopReviewPage } from "../lib/shop-repository";
export function ShopReviews({
  reviews,
  slug,
  page,
  media,
}: {
  reviews: ShopReviewPage;
  slug: string;
  page: number;
  media: string;
}) {
  const count =
    media === "photo" ? reviews.photoCount : media === "video" ? reviews.videoCount : reviews.count;
  const link = (nextPage: number, kind = media) => ({
    pathname: `/catalog/${slug}` as const,
    query: { reviewPage: nextPage, media: kind },
    hash: "reviews",
  });
  return (
    <section id="reviews" className="shop-review-section scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2>Покупатели о десертах</h2>
        <p className="shop-rating">
          {reviews.count
            ? `★ ${reviews.rating?.toLocaleString("ru-RU")} · ${reviewCount(reviews.count)}`
            : "Пока нет отзывов"}
        </p>
      </div>
      <p className="shop-note mt-3">
        Отзывы оставляют покупатели после выдачи заказа через Lakomio. Один заказ — одна оценка.
        Фото и видео прикладывают по желанию.
      </p>
      <nav className="shop-nav" aria-label="Медиа в отзывах">
        {[
          ["all", "Все", reviews.count],
          ["photo", "С фото", reviews.photoCount],
          ["video", "С видео", reviews.videoCount],
        ].map(([kind, label, n]) => (
          <Link
            key={kind}
            href={link(1, String(kind))}
            aria-current={media === kind ? "page" : undefined}
            className={media === kind ? "underline" : ""}
          >
            {label} · {n}
          </Link>
        ))}
      </nav>
      {!reviews.rows.length && (
        <p className="shop-status">
          {reviews.count
            ? "В этой подборке пока нет отзывов."
            : "Первый отзыв появится после выполненного заказа."}
        </p>
      )}
      {reviews.rows.map((review) => (
        <article key={review.id} className="shop-review">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="shop-rating" aria-label={`Оценка ${review.stars} из 5`}>
              {"★".repeat(review.stars)}
              {"☆".repeat(5 - review.stars)}
            </p>
            <time className="shop-note" dateTime={review.created_at}>
              {new Date(review.created_at).toLocaleDateString("ru-RU", {
                timeZone: "Europe/Moscow",
              })}
            </time>
          </div>
          <p className="shop-note">Покупатель · заказ получен</p>
          <p>{review.body}</p>
          <ReviewMedia media={review.media} />
        </article>
      ))}
      <nav className="shop-pagination" aria-label="Страницы отзывов">
        {page > 1 && <Link href={link(page - 1)}>← Назад</Link>}
        {page * 20 < count && <Link href={link(page + 1)}>Ещё отзывы →</Link>}
      </nav>
    </section>
  );
}
