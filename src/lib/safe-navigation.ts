/** Keep post-auth redirects inside the signed-in dashboard. */
export function safeDashboardDestination(raw: string | null | undefined): string {
  if (!raw) return "/dashboard";
  const value = raw.trim();
  if (!value.startsWith("/dashboard") || value.startsWith("//") || value.includes("\\")) return "/dashboard";
  if (/[\r\n\0]/.test(value) || value.length > 300) return "/dashboard";
  const rest = value.slice("/dashboard".length);
  if (rest && !rest.startsWith("/") && !rest.startsWith("?")) return "/dashboard";
  return value;
}
