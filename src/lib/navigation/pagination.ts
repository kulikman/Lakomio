export const MAX_PAGE = 10_000;

/** Use the first query value and reject partial numbers such as "2x" or "2.5". */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return 1;
  return Math.min(MAX_PAGE, Math.max(1, Number(raw)));
}
