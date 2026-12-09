import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";
import { getAppOrigin } from "@/lib/queries";
import { createOAuthClient, safeNext } from "@/lib/supabase/oauth";
import { isSupabaseAuthEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// OAuth callback: exchanges the code for a Supabase Auth user, then signs the visitor in
// with the app's own session cookie. A local profile is created on first sign-in.
export async function GET(request: Request) {
  const origin = await getAppOrigin();
  const url = new URL(request.url);
  const fail = () => NextResponse.redirect(new URL("/login?error=google", origin));
  if (!isSupabaseAuthEnabled()) return fail();

  const code = url.searchParams.get("code");
  if (!code) return fail();

  let authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> };
  try {
    const { client, clear } = await createOAuthClient();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    await clear(); // the verifier was consumed (or the code was invalid) → cookie removed
    if (error || !data.user?.email) return fail();
    authUser = data.user;
  } catch {
    return fail();
  }

  const email = authUser.email!.trim().toLowerCase().slice(0, 120);
  try {
    let [profile] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (!profile) {
      const meta = authUser.user_metadata ?? {};
      const displayName = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "";
      const name = (displayName.trim() || email.split("@")[0]).slice(0, 60) || "مستخدم";
      // Supabase manages the password; the local hash is random and can never be used to log in.
      const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
      await db.insert(users).values({ id: authUser.id, name, email, passwordHash }).onConflictDoNothing();
      [profile] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    }
    if (!profile) return fail();
    await createSession(profile.id);
  } catch {
    return fail();
  }

  return NextResponse.redirect(new URL(safeNext(url.searchParams.get("next")), origin));
}
