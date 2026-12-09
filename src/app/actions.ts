"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signUpAction(input: { name: string; email: string; password: string }): Promise<ActionResult> {
  const name = String(input?.name ?? "").trim().slice(0, 60);
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 120);
  const password = String(input?.password ?? "");
  if (name.length < 2) return { ok: false, error: "اكتب اسمك، حرفين على الأقل." };
  if (!EMAIL_PATTERN.test(email)) return { ok: false, error: "الإيميل مش مظبوط." };
  if (password.length < 8) return { ok: false, error: "الباسورد لازم يكون 8 حروف على الأقل." };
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
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !(await verifyPassword(password, user.passwordHash))) return { ok: false, error: "الإيميل أو الباسورد غلط." };
  await createSession(user.id);
  return { ok: true, id: user.id };
}

export async function logOutAction(): Promise<void> {
  await destroySession();
}
