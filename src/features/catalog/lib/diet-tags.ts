import type { DietTag } from "@/types/database";

/**
 * Human labels for the `diet_tag` enum.
 *
 * These tags are claims made by the confectioner, not characteristics verified
 * by Lakomio — the product card must say so next to them.
 */
export const DIET_TAG_LABELS: Record<DietTag, string> = {
  sugar_free: "Без сахара",
  vegan: "Веганское",
  pp: "ПП",
  lenten: "Постное",
  gluten_free: "Без глютена",
  diabetic: "Для диабетиков",
};

/** Falls back to the raw value so a new enum member never breaks rendering. */
export function dietTagLabel(tag: string): string {
  return DIET_TAG_LABELS[tag as DietTag] ?? tag;
}
