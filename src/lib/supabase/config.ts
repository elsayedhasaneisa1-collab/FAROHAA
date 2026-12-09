// Centralized Supabase environment configuration.
// Public variables are safe for browser usage; service role key is strictly server-only.

export function getSupabasePublicConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  if (!url || !anonKey) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return { url: parsed.origin, anonKey };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

/**
 * Enables Supabase Auth automatically when NEXT_PUBLIC_SUPABASE_URL and
 * NEXT_PUBLIC_SUPABASE_ANON_KEY are provided, unless explicitly disabled
 * with SUPABASE_AUTH_ENABLED=false.
 */
export function isSupabaseAuthEnabled(): boolean {
  if (process.env.SUPABASE_AUTH_ENABLED?.trim().toLowerCase() === "false") {
    return false;
  }
  return isSupabaseConfigured();
}

export function getSupabaseServiceRoleKey(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must never be accessed in the browser");
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  return key || null;
}

export function isSupabaseAdminConfigured(): boolean {
  return isSupabaseConfigured() && getSupabaseServiceRoleKey() !== null;
}
