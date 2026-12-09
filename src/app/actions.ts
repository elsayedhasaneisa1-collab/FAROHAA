"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { getSupabaseAdminClient, getSupabaseAuthClient, isSupabaseAuthEnabled } from "@/lib/supabase/server";

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENERIC_AUTH_ERROR = "الإيميل أو الباسورد غلط.";

/**
 * Supabase Auth sign-up (opt-in via SUPABASE_AUTH_ENABLED=true).
 * The Supabase Auth user id becomes the local profile id so RLS (auth.uid() = user_id)
 * stays consistent, and the existing session cookie keeps working unchanged.
 */
async function signUpWithSupabase(name: string, email: string, password: string): Promise<ActionResult> {
  const admin = getSupabaseAdminClient();
  if (!admin) return { ok: false, error: "إعدادات Supabase Auth غير مكتملة." };

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });
  if (error || !data.user) {
    const message = error?.message ?? "";
    if (/already|registered|exists/i.test(message)) {
      return { ok: false, error: "الإيميل ده مسجّل قبل كده. جرّب تسجل دخول." };
    }
    return { ok: false, error: "تعذّر إنشاء الحساب دلوقتي. جرّب تاني." };
  }

  // Supabase manages the password; the local hash is random and can never be used to log in.
  const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
  await db.insert(users).values({ id: data.user.id, name, email, passwordHash }).onConflictDoNothing();
  const [profile] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!profile) return { ok: false, error: "تعذّر حفظ بيانات الحساب." };

  await createSession(profile.id);
  return { ok: true, id: profile.id };
}

/** Returns null when Supabase Auth could not decide (so the legacy password check runs). */
async function logInWithSupabase(email: string, password: string): Promise<ActionResult | null> {
  const client = getSupabaseAuthClient();
  if (!client) return null;

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) return null;

  let [profile] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!profile) {
    const name = (data.user.user_metadata?.name as string | undefined)?.slice(0, 60) || email.split("@")[0].slice(0, 60);
    const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
    await db.insert(users).values({ id: data.user.id, name, email, passwordHash }).onConflictDoNothing();
    [profile] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  }
  if (!profile) return { ok: false, error: "تعذّر تجهيز حسابك. جرّب تاني." };

  await createSession(profile.id);
  return { ok: true, id: profile.id };
}

export async function signUpAction(input: { name: string; email: string; password: string }): Promise<ActionResult> {
  const name = String(input?.name ?? "").trim().slice(0, 60);
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 120);
  const password = String(input?.password ?? "");
  if (name.length < 2) return { ok: false, error: "اكتب اسمك، حرفين على الأقل." };
  if (!EMAIL_PATTERN.test(email)) return { ok: false, error: "الإيميل مش مظبوط." };
  if (password.length < 8) return { ok: false, error: "الباسورد لازم يكون 8 حروف على الأقل." };

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return { ok: false, error: "الإيميل ده مسجّل قبل كده. جرّب تسجل دخول." };

  if (isSupabaseAuthEnabled()) return signUpWithSupabase(name, email, password);

  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(users).values({ name, email, passwordHash }).returning({ id: users.id });
  await createSession(user.id);
  return { ok: true, id: user.id };
}

export async function logInAction(input: { email: string; password: string }): Promise<ActionResult> {
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 120);
  const password = String(input?.password ?? "");

  if (isSupabaseAuthEnabled()) {
    // Accounts created before Supabase Auth keep working through the local password check.
    const result = await logInWithSupabase(email, password);
    if (result) return result;
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !(await verifyPassword(password, user.passwordHash))) return { ok: false, error: GENERIC_AUTH_ERROR };
  await createSession(user.id);
  return { ok: true, id: user.id };
}

export async function logOutAction(): Promise<void> {
  await destroySession();
}
