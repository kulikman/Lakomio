/**
 * The operator verifies hosting and network routes before pinning an origin.
 * A hostname or a country-code domain alone cannot establish residency.
 */
export function approvedOrigin(value: string, approved: string | undefined): string {
  const url = new URL(value);
  if (value !== url.origin && value !== url.origin + "/") {
    throw new Error("Expected an exact service origin");
  }
  if (
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    ["http:", "https:"].includes(url.protocol)
  )
    return url.origin;
  if (
    url.protocol !== "https:" ||
    url.origin !== approved ||
    /(^|\.)(supabase\.co|supabase\.in|upstash\.io|upstash\.com|vercel\.app|npmjs\.org|npmjs\.com|yarnpkg\.com)\.?$/i.test(
      url.hostname
    )
  ) {
    throw new Error("Service origin is not approved for the Russian deployment");
  }
  return url.origin;
}
