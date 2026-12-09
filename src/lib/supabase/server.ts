// Server-only Supabase clients. Keys are read from environment variables and are
// never exposed to the browser: this module must only be imported by server code
// (server actions / route handlers).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL?.trim();
const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

const AUTH_OPTIONS = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
} as const;

/** Supabase Auth is opt-in: the existing email/password login stays active unless this is true. */
export function isSupabaseAuthEnabled(): boolean {
  return process.env.SUPABASE_AUTH_ENABLED === "true" && !!url && !!anonKey && !!serviceRoleKey;
}

/** Public (anon / publishable) key client — used only for end-user sign-in. */
export function getSupabaseAuthClient(): SupabaseClient | null {
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, { auth: AUTH_OPTIONS });
}

/** Service-role client — server-only, bypasses RLS. Used for admin user creation. */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, { auth: AUTH_OPTIONS });
}

export function isSupabaseConfigured(): boolean {
  return !!url && !!anonKey;
}
