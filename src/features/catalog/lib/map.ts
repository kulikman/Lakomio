import { isSafeAmount } from "@/domain/catalog/money";
import type { CatalogProduct, ProductPhoto } from "@/domain/catalog/product";
import type { ProductLabel, Tables } from "@/types/database";

/**
 * Shape of a `products` row joined with its seller and photos, as returned by
 * the repository. Kept here so the mapper is the only place that knows about
 * database column names.
 */
export type ProductRow = Tables<"products"> & {
  sellers: Pick<Tables<"sellers">, "id" | "slug" | "display_name" | "status"> | null;
  product_photos: ({ managed?: boolean } & Pick<
    Tables<"product_photos">,
    "id" | "storage_path" | "alt" | "position"
  >)[];
};

export type PublicUrl = (path: string) => string;

const SUPPORTED_CURRENCY = "RUB" as const;

/**
 * Turns one row into the domain type, or `null` when the row must not reach the
 * buyer. RLS already filters by status; this guard covers rows that slipped in
 * through a manual fix (price 0, archived product, unverified seller) so one bad
 * record never breaks the whole catalog page.
 */
export function mapProductRow(row: ProductRow, publicUrl: PublicUrl): CatalogProduct | null {
  const seller = row.sellers;

  if (!seller || seller.status !== "verified") return null;
  if (row.status !== "published") return null;
  if (!isSafeAmount(row.price_kopecks) || row.price_kopecks <= 0) return null;
  if (row.currency !== SUPPORTED_CURRENCY) return null;

  const photos: ProductPhoto[] = [...row.product_photos]
    .sort((left, right) => left.position - right.position)
    .map((photo) => ({
      id: photo.id,
      url: photo.managed ? "/api/photos/" + photo.id : publicUrl(photo.storage_path),
      alt: photo.alt,
      position: photo.position,
    }));

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    price: { amountKopecks: row.price_kopecks, currency: SUPPORTED_CURRENCY },
    leadTimeHours: row.lead_time_hours,
    dietTags: row.diet_tags,
    seller: { id: seller.id, slug: seller.slug, displayName: seller.display_name },
    photos,
  };
}

export function mapProductRows(rows: ProductRow[], publicUrl: PublicUrl): CatalogProduct[] {
  return rows.flatMap((row) => {
    const product = mapProductRow(row, publicUrl);
    return product ? [product] : [];
  });
}

export function withSaleOption(
  product: CatalogProduct,
  option?: ProductLabel & { price_kopecks: number }
): CatalogProduct {
  if (!option) return product;
  return {
    ...product,
    price: { ...product.price, amountKopecks: option.price_kopecks },
    label: {
      product_id: option.product_id,
      composition: option.composition,
      allergens: option.allergens,
      nutrition: option.nutrition,
    },
  };
}
