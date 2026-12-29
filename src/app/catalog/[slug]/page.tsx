import { buttonVariants } from "@/components/ui/button";
import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Star } from "lucide-react";
import { notFound } from "next/navigation";
import { getCatalogPageWithMore, parsePageParam } from "@/features/catalog";
import {
  getStorefront,
  InquiryForm,
  getShopData,
  ShopGrid,
  ShopReviews,
  reviewCount,
} from "@/features/seller";
import "@/features/seller/ui/storefront.css";
import { getCurrentRoles } from "@/lib/auth/roles";
import { missingConsents, returnPath } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const path = "/catalog/" + slug;
  if (returnPath(path) !== path) return { title: "Витрина не найдена" };
  try {
    const shop = await getStorefront(slug);
    if (!shop) return { title: "Витрина не найдена" };
    const about = shop.about?.trim();
    return {
      title: `${shop.display_name} — кондитер · ${shop.city}`,
      description: about
        ? about.slice(0, 160)
        : "Витрина Lakomio: пирожные, круассаны, выпечка и кондитерские изделия.",
      alternates: { canonical: path },
      openGraph: {
        title: `${shop.display_name} — кондитер · ${shop.city}`,
        description: about
          ? about.slice(0, 160)
          : "Витрина Lakomio: пирожные, круассаны, выпечка и кондитерские изделия.",
        url: path,
      },
    };
  } catch {
    return { title: "Витрина недоступна" };
  }
}

export default async function Shop({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; reviewPage?: string; media?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const page = parsePageParam(query.page);
  const reviewPage = parsePageParam(query.reviewPage);
  const media = ["photo", "video"].includes(query.media ?? "") ? query.media! : "all";
  const path = "/catalog/" + slug;
  if (returnPath(path) !== path) notFound();
  const shop = await getStorefront(slug);
  if (!shop) notFound();
  const [catalog, user] = await Promise.all([
    getCatalogPageWithMore(page, shop.id),
    getCurrentRoles(),
  ]);
  const data = await getShopData(
    shop.id,
    catalog.products.map((p) => p.id),
    reviewPage,
    media
  );
  const next = !user.id
    ? "/login"
    : missingConsents(await getAcceptedConsents(user.id)).length
      ? "/consent"
      : null;
  return (
    <section className="shop">
      <div className="shop-wrap">
        <Link href="/catalog" className="shop-note inline-flex min-h-11 items-center underline">
          ← Все кондитеры и десерты
        </Link>
        <header className="shop-heading">
          <p className="shop-kicker">{shop.city} · кондитерская</p>
          <h1>{shop.display_name}</h1>
          <p className="shop-description whitespace-pre-line">{shop.about}</p>
          <a href="#reviews" className="shop-rating inline-flex min-h-11 items-center">
            {data.reviews?.count ? (
              <>
                <Star size={16} fill="currentColor" aria-hidden="true" />
                {data.reviews.rating?.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ·{" "}
                {reviewCount(data.reviews.count)}
              </>
            ) : (
              "Пока нет отзывов"
            )}
          </a>
        </header>
        <nav className="shop-nav" aria-label="Разделы витрины">
          <a href="#desserts">Изделия</a>
          <a href="#reviews">Отзывы с фото и видео</a>
          <a href="#receiving">Получение</a>
        </nav>
        <div id="desserts" className="scroll-mt-24">
          <h2 className="sr-only">Выберите своё изделие</h2>
          {!catalog.products.length && (
            <p className="shop-status mt-6">
              Изделия скоро появятся. Пока можно обсудить индивидуальный заказ.
            </p>
          )}
          <ShopGrid
            products={catalog.products}
            options={data.options}
            settings={data.fulfillment}
            slug={slug}
            today={shop.today}
            next={next}
            buyer={user.id}
            ratings={data.reviews?.products ?? []}
          />
          <nav className="shop-pagination" aria-label="Страницы изделий">
            {page > 1 && (
              <Link
                href={{ pathname: `/catalog/${slug}`, query: { page: page - 1 }, hash: "desserts" }}
              >
                ← Назад
              </Link>
            )}
            {catalog.hasMore && (
              <Link
                href={{ pathname: `/catalog/${slug}`, query: { page: page + 1 }, hash: "desserts" }}
              >
                Ещё изделия →
              </Link>
            )}
          </nav>
        </div>
        <section id="receiving" className="shop-summary mt-12 scroll-mt-24">
          <h2 className="text-2xl">Как получить заказ</h2>
          {data.fulfillment?.pickup && (
            <p className="mt-3">Самовывоз · {data.fulfillment.pickupNote}</p>
          )}
          {data.fulfillment?.delivery && (
            <p className="mt-3">
              Доставка · {data.fulfillment.deliveryArea} ·{" "}
              {new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" }).format(
                data.fulfillment.deliveryFee / 100
              )}
            </p>
          )}
          {!data.fulfillment?.pickup && !data.fulfillment?.delivery && (
            <p className="mt-3">
              Место и стоимость получения согласуйте с кондитером в индивидуальном запросе.
            </p>
          )}
          <p className="shop-note mt-3">
            Упаковка входит в цену изделия. Срок подготовки и доступная дата зависят от изделия и
            календаря кондитера. Время получения согласуете после отправки. До подтверждения дата не
            забронирована.
          </p>
        </section>
        {data.reviews && (
          <ShopReviews reviews={data.reviews} slug={slug} page={reviewPage} media={media} />
        )}
        <details
          open={!data.fulfillment || (!data.fulfillment.pickup && !data.fulfillment.delivery)}
          id="individual-request"
          className="shop-summary mt-12 scroll-mt-24"
        >
          <summary className="shop-title text-xl">Торт или особенное изделие на заказ</summary>
          <p className="shop-note mt-3">
            Для индивидуального торта или особого оформления опишите идею. Стоимость и дату
            согласуете с кондитером.
          </p>
          {next ? (
            <Link
              className={buttonVariants({ size: "lg", className: "mt-6" })}
              href={{ pathname: next, query: { to: path } }}
            >
              {user.id ? "Открыть документы" : "Войти для отправки запроса"}
            </Link>
          ) : (
            <InquiryForm slug={slug} today={shop.today} token={randomUUID()} />
          )}
        </details>
      </div>
    </section>
  );
}
