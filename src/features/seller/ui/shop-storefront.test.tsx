import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "@/domain/catalog/product";
import type { ShopFulfillment, ShopOption } from "../lib/shop";
import { ShopCheckout } from "./shop-checkout";
import { ShopGrid } from "./shop-grid";

vi.mock("../shop-actions", () => ({ checkShopDay: vi.fn(), submitShopOrder: vi.fn() }));
vi.mock("../shop-cart-actions", () => ({
  readShopCart: vi.fn(),
  checkCartDay: vi.fn(),
  submitShopCart: vi.fn(),
}));

const product: CatalogProduct = {
  id: "40000000-0000-4000-8000-000000000001",
  slug: "croissant",
  title: "Круассан масляный",
  description: "Слоёное тесто со сливочным маслом.",
  price: { amountKopecks: 28000, currency: "RUB" },
  leadTimeHours: 0,
  dietTags: [],
  seller: { id: "seller", slug: "anna", displayName: "Анна" },
  photos: [{ id: "photo", url: "/api/photos/photo", alt: "Круассан", position: 0 }],
};
const option: ShopOption = {
  id: "40000000-0000-4000-8000-000000000002",
  product_id: product.id,
  filling: "Классический",
  weight: 90,
  portions: 1,
  price: 28000,
  composition: "Мука, масло, молоко",
  allergens: "Глютен, молоко",
  nutrition: { kcal: 400, protein: 8, fat: 22, carbs: 42 },
  active: true,
  version: 1,
};
const settings: ShopFulfillment = {
  pickup: true,
  pickupNote: "Центральный район",
  delivery: true,
  deliveryArea: "Центральный район",
  deliveryFee: 45000,
  version: 1,
};

describe("daily pastry storefront", () => {
  it("shows one portion honestly and lets the product photo open its purchase", () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopGrid, {
        products: [product],
        options: [option],
        settings,
        slug: "anna",
        today: "2027-01-01",
        next: null,
        buyer: "buyer",
        ratings: [],
      })
    );
    expect(html).toContain("1 порция");
    expect(html).toContain("90 г");
    expect(html).toContain("Выбрать Круассан масляный");
    expect(html).not.toContain("1 порций");
    expect(html).not.toContain(product.description);
    expect(html).not.toContain("На 100 г");
    expect(html).not.toContain("Состав, аллергены и КБЖУ");
  });
  it("starts with the fixed pastry variant and a separate four-step purchase", () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopCheckout, {
        product: product.id,
        title: product.title,
        description: product.description,
        slug: "anna",
        today: "2027-01-01",
        leadHours: 0,
        options: [option],
        settings,
        next: null,
        buyer: "buyer",
        onClose: () => {},
      })
    );
    expect(html).toContain('aria-label="Этапы покупки"');
    expect(html).toContain("Классический");
    expect(html).toContain("Проверка");
    expect(html).toContain(product.description);
    expect(html).toContain("На 100 г: 400 ккал");
    expect(html).toContain("Состав, аллергены и КБЖУ");
    expect(html).not.toContain("<select");
    expect(html).not.toContain('type="date"');
  });
});
