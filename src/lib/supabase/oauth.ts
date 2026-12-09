// Server-side Google OAuth (PKCE) through Supabase Auth.
// The PKCE verifier is kept in an httpOnly cookie between the redirect to the provider
// and the callback; tokens are never stored in cookies or exposed to the browser.

import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const PKCE_COOKIE = "farohaa_pkce";
const STORAGE_KEY = "farohaa-oauth";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  isServer: boolean;
};

/** Only same-site app paths are accepted as post-login destinations. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  if (value.startsWith("/login") || value.startsWith("/signup") || value.startsWith("/auth/")) return "/dashboard";
  return value;
}

export async function createOAuthClient(): Promise<{ client: SupabaseClient; persist: () => Promise<void>; clear: () => Promise<void> }> {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) throw new Error("Supabase is not configured");

  const jar = await cookies();
  const store = new Map<string, string>();
  const saved = jar.get(PKCE_COOKIE)?.value;
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as Record<string, unknown>;
      for (const [key, value] of Object.entries(parsed)) if (typeof value === "string") store.set(key, value);
    } catch {
      // Ignore a malformed cookie; the flow then fails safely at the exchange step.
    }
  }

  const storage: StorageLike = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
    isServer: true,
  };

  // persistSession must be true: with false the SDK ignores the custom storage and keeps the
  // PKCE verifier in memory, which is lost between the redirect and the callback. The session
  // itself is never written to the cookie (see persist()).
  const client = createClient(url, anonKey, {
    auth: { flowType: "pkce", storage, storageKey: STORAGE_KEY, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const persist = async () => {
    // Only PKCE verifier entries are persisted — never sessions or tokens.
    const data: Record<string, string> = {};
    for (const [key, value] of store) if (key.includes("code-verifier")) data[key] = value;
    if (Object.keys(data).length === 0) {
      jar.delete(PKCE_COOKIE);
      return;
    }
    jar.set(PKCE_COOKIE, JSON.stringify(data), {
      httpOnly: true,
      sameSite: "lax", // sent on the top-level redirect back from the provider
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 600,
    });
  };

  const clear = async () => {
    jar.delete(PKCE_COOKIE);
  };

  return { client, persist, clear };
}
