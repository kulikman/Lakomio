import { extractProductRows } from "./rows";

export interface CatalogQueryResult<Row> {
  data: Row[] | null;
  error: unknown;
}

/**
 * Turns a Supabase result into rows, or throws.
 *
 * A failed query must not be rendered as "the catalog is coming soon": an outage
 * would look like a launch state and nobody would react. Throwing lets the error
 * boundary (and Sentry) surface it, while an empty result stays a normal state.
 */
export function unwrapCatalogRows<Row>(
  result: CatalogQueryResult<Row>,
  onError?: (error: unknown) => void
): Row[] {
  if (result.error) {
    onError?.(result.error);
    throw new Error("Не удалось получить список изделий");
  }

  return extractProductRows(result.data);
}
