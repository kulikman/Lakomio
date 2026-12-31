const SESSION_FREE_PATHS = new Set(["/api/health", "/api/webhooks/rusender"]);

/** Paths that must not create or refresh a Supabase session cookie. */
export function isSessionFreePath(pathname: string): boolean {
  return SESSION_FREE_PATHS.has(pathname);
}
