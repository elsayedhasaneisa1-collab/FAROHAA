"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  createSession,
  destroySession,
  getCurrentUser,
  hashPassword,
  syncSupabaseUserProfile,
  verifyPassword,
} from "@/lib/auth";
import { isSupabaseAuthEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true; id?: string; notice?: string } | { ok: false; error: string };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("already registered") || lower.includes("already exists") || lower.includes("user already")) {
    return "الإيميل ده مسجّل قبل كده. جرّب تسجل دخول.";
  }
  if (lower.includes("invalid login") || lower.includes("invalid credentials")) {
    return "الإيميل أو الباسورد غلط.";
  }
  if (lower.includes("email not confirmed")) {
    return "يرجى تأكيد بريدك الإلكتروني أولاً من الرابط المرسل إليك.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "محاولات كتيرة في وقت قصير. حاول مرة تانية بعد شوية.";
  }
  if (lower.includes("password")) {
    return "الباسورد لازم يكون 8 حروف على الأقل.";
  }
  return "تعذر إتمام عملية الدخول حالياً. حاول مرة أخرى.";
}

export async function signUpAction(input: { name: string; email: string; password: string }): Promise<ActionResult> {
  const name = String(input?.name ?? "").trim().slice(0, 60);
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 120);
  const password = String(input?.password ?? "");
  if (name.length < 2) return { ok: false, error: "اكتب اسمك، حرفين على الأقل." };
  if (!EMAIL_PATTERN.test(email)) return { ok: false, error: "الإيميل مش مظبوط." };
  if (password.length < 8) return { ok: false, error: "الباسورد لازم يكون 8 حروف على الأقل." };

  if (isSupabaseAuthEnabled()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { ok: false, error: "خدمة المصادقة غير مهيأة حالياً." };

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error || !data.user) {
      return { ok: false, error: mapSupabaseAuthError(error?.message ?? "") };
    }
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { ok: false, error: "الإيميل ده مسجّل قبل كده. جرّب تسجل دخول." };
    }

    const profile = await syncSupabaseUserProfile(data.user, name);
    if (!data.session) {
      return { ok: true, id: profile?.id ?? data.user.id, notice: "تم إنشاء حسابك! افحص إيميلك لتأكيد الحساب قبل تسجيل الدخول." };
    }
    return { ok: true, id: profile?.id ?? data.user.id };
  }

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return { ok: false, error: "الإيميل ده مسجّل قبل كده. جرّب تسجل دخول." };
  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(users).values({ name, email, passwordHash }).returning({ id: users.id });
  await createSession(user.id);
  return { ok: true, id: user.id };
}

export async function logInAction(input: { email: string; password: string }): Promise<ActionResult> {
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 120);
  const password = String(input?.password ?? "");
  if (!EMAIL_PATTERN.test(email) || !password) return { ok: false, error: "الإيميل أو الباسورد غلط." };

  if (isSupabaseAuthEnabled()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { ok: false, error: "خدمة المصادقة غير مهيأة حالياً." };

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      return { ok: false, error: mapSupabaseAuthError(error?.message ?? "") };
    }
    const profile = await syncSupabaseUserProfile(data.user);
    if (!profile) {
      await supabase.auth.signOut().catch(() => undefined);
      return { ok: false, error: "هذا الحساب غير مفعّل حالياً." };
    }
    return { ok: true, id: profile.id };
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
    return { ok: false, error: "الإيميل أو الباسورد غلط." };
  }
  await createSession(user.id);
  return { ok: true, id: user.id };
}

export async function logOutAction(): Promise<void> {
  await destroySession();
}

/** Updates strictly the authenticated user's own safe profile fields (name, avatarUrl). */
export async function updateProfileAction(input: { name?: string; avatarUrl?: string }): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول." };

  const updates: { name?: string; avatarUrl?: string; updatedAt: Date } = { updatedAt: new Date() };

  if (input.name !== undefined) {
    const cleanName = String(input.name).trim().slice(0, 60);
    if (cleanName.length < 2) return { ok: false, error: "اكتب اسمك، حرفين على الأقل." };
    updates.name = cleanName;
  }

  if (input.avatarUrl !== undefined) {
    const raw = String(input.avatarUrl).trim();
    if (!raw) {
      updates.avatarUrl = "";
    } else if (raw.startsWith("/api/media/") && !raw.includes("..") && raw.length <= 1500) {
      updates.avatarUrl = raw;
    } else {
      try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("bad protocol");
        if (raw.length > 1500) throw new Error("too long");
        updates.avatarUrl = parsed.href;
      } catch {
        return { ok: false, error: "رابط الصورة غير صالح." };
      }
    }
  }

  await db.update(users).set(updates).where(eq(users.id, user.id));
  revalidatePath("/dashboard", "layout");
  return { ok: true, id: user.id };
}
