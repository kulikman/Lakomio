import { describe, expect, it } from "vitest";

import { formatKopecks } from "@/domain/catalog/money";

import { mapProductRow, mapProductRows, type ProductRow } from "./map";

const publicUrl = (path: string): string => `https://cdn.test/product-photos/${path}`;

function row(overrides: Partial<ProductRow> = {}): ProductRow {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    seller_id: "22222222-2222-2222-2222-222222222222",
    slug: "medovik",
    title: "Медовик",
    description: "Классический медовик из десяти коржей со сметанным кремом.",
    price_kopecks: 250000,
    currency: "RUB",
    weight_grams: 1200,
    portions: 8,
    lead_time_hours: 24,
    diet_tags: ["sugar_free"],
    status: "published",
    published_at: "2026-12-01T10:00:00.000Z",
    created_at: "2026-11-30T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
    sellers: {
      id: "22222222-2222-2222-2222-222222222222",
      slug: "anna",
      display_name: "Анна",
      status: "verified",
    },
    product_photos: [
      { id: "photo-2", storage_path: "products/p/2.webp", alt: "Второе", position: 1 },
      { id: "photo-1", storage_path: "products/p/1.webp", alt: "Первое", position: 0 },
    ],
    ...overrides,
  };
}

describe("mapProductRow", () => {
  it("переносит строку в доменный тип", () => {
    const product = mapProductRow(row(), publicUrl);

    expect(product).not.toBeNull();
    expect(product?.title).toBe("Медовик");
    expect(product?.seller.displayName).toBe("Анна");
    expect(product?.price).toEqual({ amountKopecks: 250000, currency: "RUB" });
    expect(product && formatKopecks(product.price)).toBe("2 500 ₽");
    expect(product?.dietTags).toEqual(["sugar_free"]);
  });

  it("сортирует фото по позиции и строит ссылки", () => {
    const product = mapProductRow(row(), publicUrl);

    expect(product?.photos.map((photo) => photo.id)).toEqual(["photo-1", "photo-2"]);
    expect(product?.photos[0]?.url).toBe("https://cdn.test/product-photos/products/p/1.webp");
  });

  it("отбрасывает строку без кондитера", () => {
    expect(mapProductRow(row({ sellers: null }), publicUrl)).toBeNull();
  });

  it("отбрасывает неопубликованное изделие", () => {
    expect(mapProductRow(row({ status: "archived" }), publicUrl)).toBeNull();
    expect(mapProductRow(row({ status: "draft" }), publicUrl)).toBeNull();
  });

  it("отбрасывает изделие непроверенного кондитера", () => {
    const pending = row({
      sellers: {
        id: "22222222-2222-2222-2222-222222222222",
        slug: "anna",
        display_name: "Анна",
        status: "pending",
      },
    });

    expect(mapProductRow(pending, publicUrl)).toBeNull();
  });

  it("отбрасывает нулевую и небезопасную цену", () => {
    expect(mapProductRow(row({ price_kopecks: 0 }), publicUrl)).toBeNull();
    expect(
      mapProductRow(row({ price_kopecks: Number.MAX_SAFE_INTEGER + 2 }), publicUrl)
    ).toBeNull();
  });

  it("отбрасывает неподдерживаемую валюту", () => {
    expect(mapProductRow(row({ currency: "USD" }), publicUrl)).toBeNull();
  });
});

describe("mapProductRows", () => {
  it("сохраняет порядок и выбрасывает битые строки", () => {
    const products = mapProductRows(
      [
        row({ id: "first", slug: "first", title: "Первый" }),
        row({ id: "broken", sellers: null }),
        row({ id: "second", slug: "second", title: "Второй" }),
      ],
      publicUrl
    );

    expect(products.map((product) => product.id)).toEqual(["first", "second"]);
  });
});
