import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, type User } from "@/db/schema";
import { isSupabaseAuthEnabled } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const SESSION_COOKIE = "dalil_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function scryptAsync(password: string, salt: string, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [algorithm, salt, hash] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = await scryptAsync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeHttpAvatarUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1500) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
  } catch {
    // Ignore malformed avatar URL.
  }
  return "";
}

/** Random public key used in public identifiers. */
export function newPublicKey(): string {
  return randomUUID().replaceAll("-", "").slice(0, 20);
}

/**
 * Ensures a public.users profile row exists and is linked to a verified Supabase Auth user
 * (including Google OAuth users with name/full_name and avatar_url/picture metadata).
 * Safe against concurrent creation by the PostgreSQL auth.users trigger.
 */
export async function syncSupabaseUserProfile(
  authUser: SupabaseAuthUser,
  fallbackName?: string,
): Promise<User | null> {
  const email = (authUser.email ?? "").trim().toLowerCase().slice(0, 120);
  if (!email) return null;

  const avatarUrl = safeHttpAvatarUrl(authUser.user_metadata?.avatar_url ?? authUser.user_metadata?.picture);

  const [byAuthId] = await db.select().from(users).where(eq(users.authUserId, authUser.id)).limit(1);
  if (byAuthId) {
    if (!byAuthId.isActive) return null;
    if (!byAuthId.avatarUrl && avatarUrl) {
      const [updated] = await db
        .update(users)
        .set({ avatarUrl, updatedAt: new Date() })
        .where(eq(users.id, byAuthId.id))
        .returning();
      return updated ?? byAuthId;
    }
    return byAuthId;
  }

  // Link an existing unlinked account with the same verified email without losing its gifts.
  const [linked] = await db
    .update(users)
    .set({
      authUserId: authUser.id,
      ...(avatarUrl ? { avatarUrl } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(users.email, email), isNull(users.authUserId)))
    .returning();
  if (linked) return linked.isActive ? linked : null;

  const metaName =
    typeof authUser.user_metadata?.name === "string"
      ? authUser.user_metadata.name
      : typeof authUser.user_metadata?.full_name === "string"
        ? authUser.user_metadata.full_name
        : "";
  const rawName = (fallbackName || metaName || email.split("@")[0] || "مستخدم").trim().slice(0, 60);
  const safeName = rawName.length >= 2 ? rawName : "مستخدم";

  const inserted = await db
    .insert(users)
    .values({
      id: authUser.id,
      authUserId: authUser.id,
      email,
      name: safeName,
      passwordHash: null,
      role: "user",
      avatarUrl,
      isActive: true,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted[0]) return inserted[0].isActive ? inserted[0] : null;

  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!existing || !existing.isActive) return null;
  if (existing.authUserId && existing.authUserId !== authUser.id) return null;
  return existing;
}

/**
 * Finds or creates a public.users profile for a verified direct Google OAuth account
 * (used when running with local DB sessions and GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).
 */
export async function upsertGoogleUserProfile(input: {
  email: string;
  name: string;
  avatarUrl?: string;
}): Promise<User | null> {
  const email = input.email.trim().toLowerCase().slice(0, 120);
  if (!email) return null;

  const avatarUrl = safeHttpAvatarUrl(input.avatarUrl);
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    if (!existing.isActive) return null;
    if (!existing.avatarUrl && avatarUrl) {
      const [updated] = await db
        .update(users)
        .set({ avatarUrl, updatedAt: new Date() })
        .where(eq(users.id, existing.id))
        .returning();
      return updated ?? existing;
    }
    return existing;
  }

  const rawName = (input.name || email.split("@")[0] || "مستخدم").trim().slice(0, 60);
  const safeName = rawName.length >= 2 ? rawName : "مستخدم";

  const inserted = await db
    .insert(users)
    .values({
      email,
      name: safeName,
      passwordHash: null,
      role: "user",
      avatarUrl,
      isActive: true,
    })
    .onConflictDoNothing({ target: users.email })
    .returning();

  if (inserted[0]) return inserted[0].isActive ? inserted[0] : null;

  const [raceExisting] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return raceExisting && raceExisting.isActive ? raceExisting : null;
}

/** Inserts a hashed server session row and returns the raw cookie token + expiry. */
export async function issueSessionRecord(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function createSession(userId: string): Promise<void> {
  const { token, expiresAt } = await issueSessionRecord(userId);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true" || Boolean(process.env.APP_URL?.trim().startsWith("https://")),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  if (isSupabaseAuthEnabled()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
  }

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  if (isSupabaseAuthEnabled()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return null;
      return syncSupabaseUserProfile(data.user);
    }
  }

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date()), eq(users.isActive, true)))
    .limit(1);

  return row?.user ?? null;
});
