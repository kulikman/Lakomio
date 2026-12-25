/**
 * Public API of the catalog feature.
 *
 * Everything outside `src/features/catalog` (pages, other features) imports from
 * here only: deep paths under `lib/` are blocked by `no-restricted-imports`.
 */
export type { CatalogProduct, ProductPhoto } from "@/domain/catalog/product";
export type { SellerSummary } from "@/domain/catalog/seller";

export { dietTagLabel } from "./lib/diet-tags";
export { CATALOG_MAX_PAGE, CATALOG_PAGE_SIZE, parsePageParam } from "./lib/pagination";
export { getCatalogPage, getCatalogPageWithMore } from "./lib/repository";
export { ProductCard } from "./ui/product-card";
