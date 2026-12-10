/** Internal paths allowed as post-auth destinations (dashboard + marketplace areas). */
const ALLOWED_PREFIXES = ["/dashboard", "/marketplace", "/sell", "/seller", "/orders", "/stores", "/owner", "/wallet"];

/** Keep post-auth redirects inside known first-party areas (no open redirects). */
export function safeDashboardDestination(raw: string | null | undefined): string {
  if (!raw) return "/dashboard";
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/dashboard";
  if (/[\r\n\0]/.test(value) || value.length > 300) return "/dashboard";
  for (const prefix of ALLOWED_PREFIXES) {
    if (!value.startsWith(prefix)) continue;
    const rest = value.slice(prefix.length);
    if (!rest || rest.startsWith("/") || rest.startsWith("?")) return value;
  }
  return "/dashboard";
}
