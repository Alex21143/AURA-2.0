/** Where to go after signing in: only a path on this site (no open redirects, no loop back to /signin). */
export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || raw.startsWith("/signin")) return "/";
  return raw;
}
