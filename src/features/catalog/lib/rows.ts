/**
 * Single place where a Supabase response becomes a list.
 *
 * A denied or failed query yields `null` data, and the page must not have to
 * know that: an empty list renders the "catalog is coming" state.
 */
export function extractProductRows<Row>(data: Row[] | null | undefined): Row[] {
  return Array.isArray(data) ? data : [];
}
