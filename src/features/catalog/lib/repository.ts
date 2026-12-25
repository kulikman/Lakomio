import "server-only";

import type { CatalogProduct } from "@/domain/catalog/product";
import { getClientEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

import { CATALOG_PAGE_SIZE } from "./pagination";
import { mapProductRows, type PublicUrl } from "./map";
import { unwrapCatalogRows } from "./query-result";

/**
 * Published products of verified sellers.
 *
 * Status filtering is the job of RLS: the query must not repeat it, otherwise
 * the rule lives in two places and drifts. The join on `sellers` is inner so a
 * product without a seller can never reach the mapper.
 */
async function getCatalogProducts(
  page: number,
  sellerId: string | undefined,
  size: number
): Promise<CatalogProduct[]> {
  const supabase = await createClient();
  const from = (page - 1) * CATALOG_PAGE_SIZE;
  const to = from + size - 1;

  const query = supabase
    .from("products")
    .select(
      "id, seller_id, slug, title, description, price_kopecks, currency, weight_grams, portions, lead_time_hours, diet_tags, status, published_at, created_at, updated_at, sellers!inner(id, slug, display_name, status), product_photos(id, managed, storage_path, alt, position)"
    )
    .order("published_at", { ascending: false })
    .range(from, to);

  const { data, error } = await (sellerId ? query.eq("seller_id", sellerId) : query);
  const rows = unwrapCatalogRows({ data, error }, (cause) =>
    logger.error("catalog query failed", cause, { page })
  );

  const products = mapProductRows(rows, createPublicUrl());
  if (!products.length) return products;
  const labels = await supabase
    .from("product_labels")
    .select("product_id,composition,allergens,nutrition")
    .in(
      "product_id",
      products.map((p) => p.id)
    );
  if (labels.error) throw new Error("Не удалось получить сведения о составе");
  const byId = new Map(labels.data.map((l) => [l.product_id, l]));
  return products.map((product) => ({ ...product, label: byId.get(product.id) }));
}

export async function getCatalogPage(page: number, sellerId?: string): Promise<CatalogProduct[]> {
  return getCatalogProducts(page, sellerId, CATALOG_PAGE_SIZE);
}

export async function getCatalogPageWithMore(
  page: number,
  sellerId?: string
): Promise<{ products: CatalogProduct[]; hasMore: boolean }> {
  const products = await getCatalogProducts(page, sellerId, CATALOG_PAGE_SIZE + 1);
  return {
    products: products.slice(0, CATALOG_PAGE_SIZE),
    hasMore: products.length > CATALOG_PAGE_SIZE,
  };
}

function createPublicUrl(): PublicUrl {
  const base = `${getClientEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/product-photos/`;
  return (path) => `${base}${path}`;
}
