"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { GIFT_EFFECTS, OCCASIONS, REACTIONS, isTemplateId } from "@/lib/gifts";
import type { GiftConfig } from "@/lib/templates";

type Result = { ok: true; token?: string } | { ok: false; error: string };
const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const NOT_FOUND = "الهدية مش موجودة.";

function refresh() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/gifts");
}

function sanitizeConfig(template: string, raw: unknown): GiftConfig {
  const input = (raw ?? {}) as Record<string, unknown>;
  const config: GiftConfig = {};

  if (template === "birthday" && input.age !== undefined && input.age !== "") {
    const age = Math.round(Number(input.age));
    if (Number.isFinite(age)) config.age = Math.min(120, Math.max(1, age));
  }

  if (template === "love" && typeof input.photoUrl === "string" && input.photoUrl.trim()) {
    try {
      const url = new URL(input.photoUrl.trim());
      if (["https:", "http:"].includes(url.protocol) && input.photoUrl.length <= 1500) config.photoUrl = url.href;
    } catch {
      // Ignore invalid photo URLs; the rest of the gift is still created.
    }
  }

  if ((template === "thanks" || template === "success") && typeof input.headline === "string") {
    const headline = input.headline.trim().slice(0, 90);
    if (headline) config.headline = headline;
  }

  return config;
}

export async function createGiftAction(input: {
  template?: string;
  config?: GiftConfig;
  recipientName: string;
  senderName: string;
  occasion: string;
  message: string;
  surpriseUrl: string;
  effect?: string;
  unlockAt?: string;
}): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول عشان تبعت هديتك." };

  const template = isTemplateId(input?.template) ? input.template : "surprise";
  const effect = GIFT_EFFECTS.some((e) => e.id === input?.effect) ? String(input.effect) : "confetti";
  const recipientName = String(input?.recipientName ?? "").trim().slice(0, 60);
  const senderName = String(input?.senderName ?? "").trim().slice(0, 60);
  const occasion = OCCASIONS.includes(input?.occasion) ? input.occasion : "مناسبة خاصة";
  const message = String(input?.message ?? "").trim().slice(0, 600);

  if (recipientName.length < 2 || senderName.length < 2) return { ok: false, error: "اكتب اسم المرسل والمستلم، حرفين على الأقل لكل اسم." };
  if (message.length < 10) return { ok: false, error: "الرسالة لازم تكون 10 حروف على الأقل." };

  let surpriseUrl = "";
  const rawUrl = String(input?.surpriseUrl ?? "").trim();
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (!["https:", "http:"].includes(parsed.protocol) || rawUrl.length > 1500) throw new Error("bad url");
      surpriseUrl = parsed.href;
    } catch {
      return { ok: false, error: "رابط المفاجأة لازم يبدأ بـ https:// أو http:// ويكون صالح." };
    }
  }

  let unlockAt: Date | null = null;
  const rawUnlock = String(input?.unlockAt ?? "").trim();
  if (rawUnlock) {
    const date = new Date(rawUnlock);
    if (Number.isNaN(date.getTime())) return { ok: false, error: "ميعاد الفتح مش مظبوط." };
    if (date.getTime() <= Date.now() + 30_000) return { ok: false, error: "ميعاد الفتح لازم يكون في المستقبل." };
    if (date.getTime() > Date.now() + 366 * DAY_MS) return { ok: false, error: "أقصى ميعاد للفتح سنة من النهارده." };
    unlockAt = date;
  }

  const config = sanitizeConfig(template, input?.config);
  const token = randomBytes(24).toString("base64url");
  await db.insert(gifts).values({
    userId: user.id,
    token,
    template,
    config,
    effect,
    recipientName,
    senderName,
    occasion,
    message,
    surpriseUrl,
    unlockAt,
  });
  refresh();
  return { ok: true, token };
}

export async function openGiftAction(
  token: string,
): Promise<{ ok: true; message: string; surpriseUrl: string } | { ok: false; error: string; unlockAt?: string }> {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return { ok: false, error: NOT_FOUND };
  const [gift] = await db
    .select({ id: gifts.id, message: gifts.message, surpriseUrl: gifts.surpriseUrl, unlockAt: gifts.unlockAt })
    .from(gifts)
    .where(eq(gifts.token, token))
    .limit(1);
  if (!gift) return { ok: false, error: NOT_FOUND };

  // The lock is enforced on the server: content never leaves before the unlock time.
  if (gift.unlockAt && gift.unlockAt.getTime() > Date.now()) {
    return { ok: false, error: "لسه بدري! الهدية هتتفتح في ميعادها.", unlockAt: gift.unlockAt.toISOString() };
  }

  await db.update(gifts).set({ openedAt: new Date() }).where(and(eq(gifts.id, gift.id), isNull(gifts.openedAt)));
  refresh();
  return { ok: true, message: gift.message, surpriseUrl: gift.surpriseUrl };
}

export async function reactToGiftAction(token: string, reaction: string, reply: string): Promise<Result> {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return { ok: false, error: NOT_FOUND };
  if (!REACTIONS.includes(reaction)) return { ok: false, error: "اختار رد فعل من الموجودين." };

  const [gift] = await db.select({ id: gifts.id, openedAt: gifts.openedAt }).from(gifts).where(eq(gifts.token, token)).limit(1);
  if (!gift) return { ok: false, error: NOT_FOUND };
  if (!gift.openedAt) return { ok: false, error: "افتح الهدية الأول." };

  const cleanReply = String(reply ?? "").trim().slice(0, 280);
  await db.update(gifts).set({ reaction, reply: cleanReply, repliedAt: new Date() }).where(eq(gifts.id, gift.id));
  refresh();
  return { ok: true };
}

export async function deleteGiftAction(id: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول." };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: NOT_FOUND };
  const rows = await db.delete(gifts).where(and(eq(gifts.id, id), eq(gifts.userId, user.id))).returning({ id: gifts.id });
  if (!rows.length) return { ok: false, error: NOT_FOUND };
  refresh();
  return { ok: true };
}
