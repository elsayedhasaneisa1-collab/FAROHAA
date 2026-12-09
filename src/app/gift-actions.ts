"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { gifts, templates } from "@/db/schema";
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

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Resolves the template id against the database catalog (active rows), then the static catalog. */
async function resolveTemplateId(value: unknown): Promise<string> {
  if (typeof value !== "string" || !/^[a-z0-9_-]{2,40}$/.test(value)) return "surprise";
  try {
    const [row] = await db
      .select({ id: templates.id })
      .from(templates)
      .where(and(eq(templates.id, value), eq(templates.isActive, true)))
      .limit(1);
    if (row) return row.id;
  } catch {
    // templates table not migrated yet → static catalog
  }
  return isTemplateId(value) ? value : "surprise";
}

/** Accepts http(s) URLs or locally uploaded /uploads files only. */
function safeMediaUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  if (!v || v.length > 1500) return undefined;
  if (v.startsWith("/api/media/")) {
    const name = v.slice("/api/media/".length);
    if (!name.includes("..") && /^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(name)) return `/api/media/${name}`;
    return undefined;
  }
  if (v.startsWith("/uploads/")) {
    const name = v.slice("/uploads/".length);
    if (!name.includes("..") && /^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(name)) return `/uploads/${name}`;
    return undefined;
  }
  try {
    const url = new URL(v);
    if (["http:", "https:"].includes(url.protocol)) return url.href;
  } catch {
    // invalid URL → drop
  }
  return undefined;
}

function sanitizeConfig(template: string, raw: unknown): GiftConfig {
  const input = (raw ?? {}) as Record<string, unknown>;
  const config: GiftConfig = {};

  const age = Math.round(Number(input.age));
  if (Number.isFinite(age) && age >= 1) config.age = Math.min(120, age);

  const photoUrl = safeMediaUrl(input.photoUrl);
  if (photoUrl) config.photoUrl = photoUrl;

  const headline = cleanText(input.headline, 90);
  if (headline) config.headline = headline;

  if (template === "birthday") {
    const greeting = cleanText(input.greeting, 600);
    if (greeting) config.greeting = greeting;
    const finalSurprise = cleanText(input.finalSurprise, 300);
    if (finalSurprise) config.finalSurprise = finalSurprise;
    if (Array.isArray(input.photos)) {
      config.photos = input.photos.slice(0, 12).map((p, i) => {
        const item = (p ?? {}) as Record<string, unknown>;
        return { id: `p_${i}`, url: safeMediaUrl(item.url) ?? "", caption: cleanText(item.caption, 60) };
      }).filter((p) => p.url);
    }
  }

  if (template === "letter") {
    const letterTitle = cleanText(input.letterTitle, 80);
    if (letterTitle) config.letterTitle = letterTitle;
    const signature = cleanText(input.signature, 80);
    if (signature) config.signature = signature;
  }

  if (template === "memories") {
    const closing = cleanText(input.closing, 600);
    if (closing) config.closing = closing;
    if (Array.isArray(input.memories)) {
      config.memories = input.memories.slice(0, 8).map((m, i) => {
        const item = (m ?? {}) as Record<string, unknown>;
        return {
          id: `m_${i}`,
          date: cleanText(item.date, 40),
          title: cleanText(item.title, 90),
          description: cleanText(item.description, 500),
          photo: safeMediaUrl(item.photo) ?? "",
        };
      }).filter((m) => m.title || m.description || m.photo);
    }
  }

  if (template === "challenge") {
    const closing = cleanText(input.closing, 600);
    if (closing) config.closing = closing;
    if (Array.isArray(input.questions)) {
      config.questions = input.questions.slice(0, 10).map((q, i) => {
        const item = (q ?? {}) as Record<string, unknown>;
        const options = Array.isArray(item.options) ? item.options.map((o) => cleanText(o, 120)).slice(0, 4) : [];
        while (options.length < 4) options.push("");
        const answer = Number(item.answer);
        return { id: `q_${i}`, q: cleanText(item.q, 160) || `سؤال ${i + 1}`, options, answer: Number.isInteger(answer) ? Math.min(3, Math.max(0, answer)) : 0 };
      });
    }
  }

  if (template === "surprise") {
    const extraSurprise = cleanText(input.extraSurprise, 400);
    if (extraSurprise) config.extraSurprise = extraSurprise;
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

  const template = await resolveTemplateId(input?.template);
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
