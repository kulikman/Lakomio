"use client";
import Image from "next/image";
import { Star } from "lucide-react";
import type { CatalogProduct } from "@/domain/catalog/product";
import { Composition } from "@/components/composition";
import { portionCount, reviewCount, type ShopFulfillment, type ShopOption } from "../lib/shop";
import { shopMoney } from "./shop-checkout";
import { ShopCart } from "./shop-cart";

export function ShopGrid({
  products,
  options,
  settings,
  slug,
  today,
  next,
  ratings,
  buyer,
}: {
  products: CatalogProduct[];
  options: ShopOption[];
  settings: ShopFulfillment | null;
  slug: string;
  today: string;
  next: "/login" | "/consent" | null;
  buyer: string | null;
  ratings: { product_id: string; rating: number; count: number }[];
}) {
  return (
    <ShopCart slug={slug} today={today} buyer={buyer} next={next} settings={settings}>
      {(open) => (
        <div className="shop-grid">
          {products.map((product) => {
            const choices = options
              .filter((o) => o.product_id === product.id && o.active)
              .sort((a, b) => a.price - b.price || a.weight - b.weight);
            const first = choices[0];
            const label = first ?? product.label;
            const rating = ratings.find((r) => r.product_id === product.id);
            const photo = product.photos[0];
            const buyable = first && settings && (settings.pickup || settings.delivery);
            return (
              <article className="shop-card" key={product.id}>
                {photo ? (
                  <button
                    type="button"
                    className="shop-photo-button"
                    aria-label={`Выбрать ${product.title}`}
                    disabled={!buyable}
                    onClick={() => open(product, choices)}
                  >
                    <Image
                      className="shop-photo"
                      src={photo.url}
                      alt={photo.alt}
                      width={600}
                      height={450}
                      sizes="(max-width: 900px) 50vw, 33vw"
                      unoptimized={photo.url.startsWith("/api/photos/")}
                    />
                  </button>
                ) : (
                  <div className="shop-photo flex items-center justify-center">
                    Фото появится скоро
                  </div>
                )}
                <div className="shop-card-body">
                  <h3>
                    {buyable ? (
                      <button
                        type="button"
                        className="min-h-11 text-left"
                        onClick={() => open(product, choices)}
                      >
                        {product.title}
                      </button>
                    ) : (
                      product.title
                    )}
                  </h3>
                  {first && (
                    <p className="shop-note">
                      {portionCount(first.portions)} · {first.weight} г
                    </p>
                  )}
                  {rating && (
                    <a href="#reviews" className="shop-rating">
                      <Star size={15} fill="currentColor" aria-hidden="true" />
                      {rating.rating.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ·{" "}
                      {reviewCount(rating.count)}
                    </a>
                  )}
                  {product.leadTimeHours > 0 && (
                    <p className="shop-note">Подготовка от {product.leadTimeHours} ч</p>
                  )}
                  <div className="shop-price">
                    <span>
                      {choices.some((choice) => choice.price !== first?.price) ? "от " : ""}
                      {shopMoney(first?.price ?? product.price.amountKopecks)}
                    </span>
                    {buyable ? (
                      <button
                        className="shop-button"
                        onClick={() => open(product, choices)}
                        aria-label={`Купить ${product.title}`}
                      >
                        Купить
                      </button>
                    ) : (
                      <a
                        className="shop-button secondary"
                        href="#individual-request"
                        onClick={() => {
                          const target = document.getElementById("individual-request");
                          if (target instanceof HTMLDetailsElement) target.open = true;
                        }}
                      >
                        Уточнить заказ
                      </a>
                    )}
                  </div>
                  {!buyable && (
                    <details>
                      <summary>Подробнее об изделии</summary>
                      <p className="shop-description">{product.description}</p>
                      {label && <Composition label={label} />}
                    </details>
                  )}
                  {!buyable && (
                    <p className="shop-note">
                      Кондитер ещё уточняет варианты или получение. Стоимость и дату согласуйте в
                      запросе.
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ShopCart>
  );
}
