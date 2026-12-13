/** Catalog pagination limits, shared by the repository and the page. */
export const CATALOG_PAGE_SIZE = 20;
export const CATALOG_MAX_LIMIT = 100;
export const CATALOG_MAX_PAGE = 10_000;

/**
 * Reads `?page=` from `searchParams`.
 *
 * Anything that is not a positive integer (`abc`, `-3`, `0`, `1.5`, an array,
 * missing) becomes the first page; huge numbers are clamped so `.range()` never
 * receives garbage such as `NaN`.
 */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return 1;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;

  return Math.min(parsed, CATALOG_MAX_PAGE);
}
