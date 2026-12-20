import type { DietTag, ProductLabel } from "@/types/database";

import type { Money } from "./money";
import type { SellerSummary } from "./seller";

export interface ProductPhoto {
  id: string;
  url: string;
  alt: string;
  position: number;
}

/** A dessert that a buyer may actually see: published, owned by a verified seller. */
export interface CatalogProduct {
  id: string;
  slug: string;
  title: string;
  description: string;
  price: Money;
  leadTimeHours: number;
  dietTags: DietTag[];
  seller: SellerSummary;
  photos: ProductPhoto[];
  label?: ProductLabel;
}
