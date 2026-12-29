import { expect, it } from "vitest";
import { withSaleOption } from "./map";
import type { CatalogProduct } from "@/domain/catalog/product";
const product: CatalogProduct = {
  id: "38000000-0000-4000-8002-000000000001",
  slug: "medovik",
  title: "Медовик",
  description: "Медовые коржи с ягодным кремом",
  price: { amountKopecks: 190000, currency: "RUB" },
  leadTimeHours: 24,
  dietTags: [],
  photos: [],
  seller: { id: "seller", slug: "anna", displayName: "Анна" },
};
it("uses price and nutrition from the same cheapest sale option", () => {
  const sale = {
    product_id: product.id,
    price_kopecks: 220000,
    composition: "Мука, вишня",
    allergens: "Глютен",
    nutrition: { kcal: 318, protein: 5, fat: 14, carbs: 40 },
  };
  const result = withSaleOption(product, sale);
  expect(result.price.amountKopecks).toBe(220000);
  expect(result.label?.nutrition?.kcal).toBe(318);
  expect(result.label?.composition).toBe("Мука, вишня");
});
it("keeps legacy products and unknown nutrition usable", () => {
  expect(withSaleOption(product)).toEqual(product);
  expect(
    withSaleOption(product, {
      product_id: product.id,
      price_kopecks: 220000,
      composition: "Мука",
      allergens: "",
      nutrition: null,
    }).label?.nutrition
  ).toBeNull();
});
