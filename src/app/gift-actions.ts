"use server";

import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  commercialLibraries,
  giftLinks,
  gifts,
  mediaAssets,
  templates,
  userEntitlements,
  type GiftStatus,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { extractMediaUrlsFromConfig } from "@/lib/media-urls";
import { MEDIA_BUCKET, parseSafeStorageKey } from "@/lib/storage";
import { GIFT_EFFECTS, OCCASIONS, REACTIONS, isTemplateId } from "@/lib/gifts";
import type { GiftConfig } from "@/lib/templates";

type Result = { ok: true; id?: string; token?: string } | { ok: false; error: string };
const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set<GiftStatus>(["draft", "published", "archived"]);
const NOT_FOUND = "الهدية مش موجودة.";

function refresh(token?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/gifts");
  if (token) revalidatePath(`/g/${token}`);
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Accepts http(s) image URLs (including hosted CDN links) or legacy local /api/media paths. */
function safeMediaUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  if (!v || v.length > 1500) return undefined;
  if (v.startsWith("/api/media/file?")) {
    try {
      const parsedUrl = new URL(v, "http://localhost");
      const key = parseSafeStorageKey(parsedUrl.searchParams.get("key") ?? "");
      if (key && key.bucket === MEDIA_BUCKET && key.key.startsWith("public/") && /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(key.key)) {
        return `/api/media/file?key=${encodeURIComponent(key.fullKey)}`;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }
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
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    // invalid URL → drop
  }
  return undefined;
}

function sanitizeConfig(template: string, raw: unknown): GiftConfig {
  const input = (raw ?? {}) as Record<string, unknown>;
  const config: GiftConfig = {};

  const photoUrl = safeMediaUrl(input.photoUrl);
  if (photoUrl) config.photoUrl = photoUrl;

  // Shared premium theme customization (Royal / Soft / Editorial / Cinematic / Minimal).
  const themeAccent = cleanText(input.themeAccent, 24);
  if (/^#[0-9a-fA-F]{3,8}$/.test(themeAccent)) config.themeAccent = themeAccent;
  if (input.themeFont === "display" || input.themeFont === "sans") config.themeFont = input.themeFont;

  const headline = cleanText(input.headline, 120);
  if (headline) config.headline = headline;
  const subtitle = cleanText(input.subtitle, 160);
  if (subtitle) config.subtitle = subtitle;
  const closing = cleanText(input.closing, 600);
  if (closing) config.closing = closing;

  const mapPhotos = (value: unknown, prefix: string) =>
    Array.isArray(value)
      ? value
          .slice(0, 8)
          .map((photo, i) => {
            const item = (photo ?? {}) as Record<string, unknown>;
            return {
              id: typeof item.id === "string" && item.id ? item.id.slice(0, 60) : `${prefix}_${i}`,
              url: safeMediaUrl(item.url) ?? "",
              caption: cleanText(item.caption, 80),
            };
          })
          .filter((photo) => photo.url)
      : [];

  // Gallery is the shared multi-image list used by the five premium templates.
  const gallery = mapPhotos(input.gallery, "g");
  if (gallery.length) config.gallery = gallery;
  // Christmas keeps its own photos list.
  const photos = mapPhotos(input.photos, "p");
  if (photos.length) config.photos = photos;

  if (Array.isArray(input.timeline)) {
    config.timeline = input.timeline
      .slice(0, 6)
      .map((item, i) => {
        const m = (item ?? {}) as Record<string, unknown>;
        return {
          id: typeof m.id === "string" && m.id ? m.id.slice(0, 60) : `m_${i}`,
          date: cleanText(m.date, 40),
          title: cleanText(m.title, 90),
          text: cleanText(m.text ?? m.description, 500),
          description: cleanText(m.description ?? m.text, 500),
          photo: safeMediaUrl(m.photo) ?? "",
        };
      })
      .filter((m) => m.title || m.text || m.photo);
  }

  // Christmas-specific letter/box fields.
  if (template === "christmas") {
    const letterTitle = cleanText(input.letterTitle, 80);
    if (letterTitle) config.letterTitle = letterTitle;
    const signature = cleanText(input.signature, 80);
    if (signature) config.signature = signature;
    const giftMessage = cleanText(input.giftMessage, 400);
    if (giftMessage) config.giftMessage = giftMessage;
    const newYearWish = cleanText(input.newYearWish, 500);
    if (newYearWish) config.newYearWish = newYearWish;
  }

  return config;
}

function parseSurpriseUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const value = String(raw ?? "").trim();
  if (!value) return { ok: true, url: "" };
  try {
    const parsed = new URL(value);
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || value.length > 1500) {
      throw new Error("bad url");
    }
    return { ok: true, url: parsed.href };
  } catch {
    return { ok: false, error: "رابط المفاجأة لازم يبدأ بـ https:// أو http:// ويكون صالح." };
  }
}

function parseUnlockAt(raw: unknown): { ok: true; date: Date | null } | { ok: false; error: string } {
  const value = String(raw ?? "").trim();
  if (!value) return { ok: true, date: null };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { ok: false, error: "ميعاد الفتح مش مظبوط." };
  if (date.getTime() <= Date.now() + 30_000) return { ok: false, error: "ميعاد الفتح لازم يكون في المستقبل." };
  if (date.getTime() > Date.now() + 366 * DAY_MS) return { ok: false, error: "أقصى ميعاد للفتح سنة من النهارده." };
  return { ok: true, date };
}

/**
 * Verifies the user is permitted to use the requested template.
 * The shipped catalog is code-defined and free; if the optional Supabase
 * `templates` catalog table has not been migrated/seeded yet, built-in templates
 * remain usable so running supabase/schema.sql is not required to create gifts.
 */
async function canUseTemplate(userId: string, userRole: string, templateId: string): Promise<boolean> {
  if (isTemplateId(templateId)) return true;
  try {
    const [tpl] = await db
      .select({ id: templates.id, isFree: templates.isFree, isActive: templates.isActive })
      .from(templates)
      .where(eq(templates.id, templateId))
      .limit(1);

    if (!tpl) return false;
    const isAdmin = userRole === "admin" || userRole === "owner";
    if (!tpl.isActive && !isAdmin) return false;
    if (tpl.isFree || isAdmin) return true;

    const [entitlement] = await db
      .select({ expiresAt: userEntitlements.expiresAt })
      .from(userEntitlements)
      .where(and(eq(userEntitlements.userId, userId), eq(userEntitlements.templateId, templateId)))
      .limit(1);

    if (!entitlement) return false;
    return !entitlement.expiresAt || entitlement.expiresAt.getTime() > Date.now();
  } catch {
    return false;
  }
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
  status?: GiftStatus;
  libraryId?: string;
}): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول عشان تبعت هديتك." };

  const template = isTemplateId(input?.template) ? input.template : "christmas";
  if (!(await canUseTemplate(user.id, user.role, template))) {
    return { ok: false, error: "لا تملك صلاحية استخدام هذا القالب." };
  }

  const effect = GIFT_EFFECTS.some((e) => e.id === input?.effect) ? String(input.effect) : "confetti";
  const status: GiftStatus = input?.status && VALID_STATUSES.has(input.status) ? input.status : "published";
  const recipientName = String(input?.recipientName ?? "").trim().slice(0, 60);
  const senderName = String(input?.senderName ?? "").trim().slice(0, 60);
  const occasion = OCCASIONS.includes(input?.occasion) ? input.occasion : "مناسبة خاصة";
  const message = String(input?.message ?? "").trim().slice(0, 600);

  if (recipientName.length < 2 || senderName.length < 2) {
    return { ok: false, error: "اكتب اسم المرسل والمستلم، حرفين على الأقل لكل اسم." };
  }
  if (message.length < 10) {
    return { ok: false, error: "الرسالة لازم تكون 10 حروف على الأقل." };
  }

  const parsedUrl = parseSurpriseUrl(input?.surpriseUrl);
  if (!parsedUrl.ok) return parsedUrl;

  const parsedUnlock = parseUnlockAt(input?.unlockAt);
  if (!parsedUnlock.ok) return parsedUnlock;

  let libraryId: string | null = null;
  if (input?.libraryId?.trim()) {
    const candidate = input.libraryId.trim();
    if (!UUID_PATTERN.test(candidate)) return { ok: false, error: "معرّف المكتبة غير صالح." };
    const [lib] = await db
      .select({ id: commercialLibraries.id, ownerId: commercialLibraries.ownerId, isPublic: commercialLibraries.isPublic })
      .from(commercialLibraries)
      .where(eq(commercialLibraries.id, candidate))
      .limit(1);
    if (!lib || (!lib.isPublic && lib.ownerId !== user.id && user.role !== "admin" && user.role !== "owner")) {
      return { ok: false, error: "لا تملك صلاحية استخدام هذه المكتبة." };
    }
    libraryId = lib.id;
  }

  const config = sanitizeConfig(template, input?.config);
  const token = randomBytes(24).toString("base64url");
  const now = new Date();

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(gifts)
      .values({
        userId: user.id,
        libraryId,
        token,
        template,
        config,
        effect,
        status,
        recipientName,
        senderName,
        occasion,
        message,
        surpriseUrl: parsedUrl.url,
        unlockAt: parsedUnlock.date,
        publishedAt: status === "published" ? now : null,
        updatedAt: now,
      })
      .returning({ id: gifts.id, token: gifts.token });

    // Upsert primary published link record (safe alongside the sync_gift_link DB trigger).
    await tx
      .insert(giftLinks)
      .values({
        giftId: inserted.id,
        userId: user.id,
        token: inserted.token,
        isActive: status === "published",
      })
      .onConflictDoNothing({ target: giftLinks.token });

    // Attach any unlinked media assets uploaded by this user that appear in config.
    const referencedUrls = extractMediaUrlsFromConfig(config);
    if (referencedUrls.length > 0) {
      await tx
        .update(mediaAssets)
        .set({ giftId: inserted.id })
        .where(
          and(
            eq(mediaAssets.userId, user.id),
            isNull(mediaAssets.giftId),
            inArray(mediaAssets.url, referencedUrls),
          ),
        );
    }

    return inserted;
  });

  refresh(created.token);
  return { ok: true, id: created.id, token: created.token };
}

/** Updates a gift owned strictly by the authenticated user and syncs its published link. */
export async function updateGiftAction(
  id: string,
  input: {
    template?: string;
    config?: GiftConfig;
    recipientName?: string;
    senderName?: string;
    occasion?: string;
    message?: string;
    surpriseUrl?: string;
    effect?: string;
    unlockAt?: string | null;
    status?: GiftStatus;
  },
): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول." };
  if (!UUID_PATTERN.test(id)) return { ok: false, error: NOT_FOUND };

  const [existing] = await db
    .select()
    .from(gifts)
    .where(and(eq(gifts.id, id), eq(gifts.userId, user.id)))
    .limit(1);
  if (!existing) return { ok: false, error: NOT_FOUND };

  const nextTemplate =
    input.template !== undefined ? (isTemplateId(input.template) ? input.template : existing.template) : existing.template;

  if (nextTemplate !== existing.template && !(await canUseTemplate(user.id, user.role, nextTemplate))) {
    return { ok: false, error: "لا تملك صلاحية استخدام هذا القالب." };
  }

  const recipientName =
    input.recipientName !== undefined ? String(input.recipientName).trim().slice(0, 60) : existing.recipientName;
  const senderName =
    input.senderName !== undefined ? String(input.senderName).trim().slice(0, 60) : existing.senderName;
  const message =
    input.message !== undefined ? String(input.message).trim().slice(0, 600) : existing.message;

  if (recipientName.length < 2 || senderName.length < 2) {
    return { ok: false, error: "اكتب اسم المرسل والمستلم، حرفين على الأقل لكل اسم." };
  }
  if (message.length < 10) {
    return { ok: false, error: "الرسالة لازم تكون 10 حروف على الأقل." };
  }

  let surpriseUrl = existing.surpriseUrl;
  if (input.surpriseUrl !== undefined) {
    const parsedUrl = parseSurpriseUrl(input.surpriseUrl);
    if (!parsedUrl.ok) return parsedUrl;
    surpriseUrl = parsedUrl.url;
  }

  let unlockAt = existing.unlockAt;
  if (input.unlockAt !== undefined) {
    const parsedUnlock = parseUnlockAt(input.unlockAt ?? "");
    if (!parsedUnlock.ok) return parsedUnlock;
    unlockAt = parsedUnlock.date;
  }

  const occasion =
    input.occasion !== undefined && OCCASIONS.includes(input.occasion) ? input.occasion : existing.occasion;
  const effect =
    input.effect !== undefined && GIFT_EFFECTS.some((e) => e.id === input.effect)
      ? String(input.effect)
      : existing.effect;
  const status: GiftStatus =
    input.status !== undefined && VALID_STATUSES.has(input.status) ? input.status : existing.status;
  const config =
    input.config !== undefined ? sanitizeConfig(nextTemplate, input.config) : (existing.config ?? {});
  const now = new Date();
  const publishedAt = status === "published" ? (existing.publishedAt ?? now) : existing.publishedAt;

  await db.transaction(async (tx) => {
    await tx
      .update(gifts)
      .set({
        template: nextTemplate,
        config,
        recipientName,
        senderName,
        occasion,
        message,
        surpriseUrl,
        effect,
        unlockAt,
        status,
        publishedAt,
        updatedAt: now,
      })
      .where(and(eq(gifts.id, existing.id), eq(gifts.userId, user.id)));

    await tx
      .update(giftLinks)
      .set({ isActive: status === "published" })
      .where(and(eq(giftLinks.giftId, existing.id), eq(giftLinks.userId, user.id)));

    const referencedUrls = extractMediaUrlsFromConfig(config);
    if (referencedUrls.length > 0) {
      await tx
        .update(mediaAssets)
        .set({ giftId: existing.id })
        .where(
          and(
            eq(mediaAssets.userId, user.id),
            isNull(mediaAssets.giftId),
            inArray(mediaAssets.url, referencedUrls),
          ),
        );
    }
  });

  refresh(existing.token);
  return { ok: true, id: existing.id, token: existing.token };
}

export async function openGiftAction(
  token: string,
): Promise<
  | { ok: true; message: string; surpriseUrl: string; config: GiftConfig | null }
  | { ok: false; error: string; unlockAt?: string }
> {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return { ok: false, error: NOT_FOUND };

  const [row] = await db
    .select({
      id: gifts.id,
      message: gifts.message,
      surpriseUrl: gifts.surpriseUrl,
      config: gifts.config,
      unlockAt: gifts.unlockAt,
      status: gifts.status,
      linkId: giftLinks.id,
      linkActive: giftLinks.isActive,
      linkExpiresAt: giftLinks.expiresAt,
    })
    .from(gifts)
    .leftJoin(giftLinks, and(eq(giftLinks.giftId, gifts.id), eq(giftLinks.token, gifts.token)))
    .where(and(eq(gifts.token, token), eq(gifts.status, "published")))
    .limit(1);

  if (!row) return { ok: false, error: NOT_FOUND };
  if (row.linkId && (!row.linkActive || (row.linkExpiresAt && row.linkExpiresAt.getTime() <= Date.now()))) {
    return { ok: false, error: NOT_FOUND };
  }

  // The lock is enforced on the server: content never leaves before the unlock time.
  if (row.unlockAt && row.unlockAt.getTime() > Date.now()) {
    return { ok: false, error: "لسه بدري! الهدية هتتفتح في ميعادها.", unlockAt: row.unlockAt.toISOString() };
  }

  const now = new Date();
  await db.update(gifts).set({ openedAt: now }).where(and(eq(gifts.id, row.id), isNull(gifts.openedAt)));
  if (row.linkId) {
    await db
      .update(giftLinks)
      .set({ openCount: sql`${giftLinks.openCount} + 1`, lastOpenedAt: now })
      .where(eq(giftLinks.id, row.linkId));
  }

  refresh();
  return { ok: true, message: row.message, surpriseUrl: row.surpriseUrl, config: row.config ?? null };
}

export async function reactToGiftAction(token: string, reaction: string, reply: string): Promise<Result> {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return { ok: false, error: NOT_FOUND };
  if (!REACTIONS.includes(reaction)) return { ok: false, error: "اختار رد فعل من الموجودين." };

  const [gift] = await db
    .select({
      id: gifts.id,
      openedAt: gifts.openedAt,
      linkId: giftLinks.id,
      linkActive: giftLinks.isActive,
      linkExpiresAt: giftLinks.expiresAt,
    })
    .from(gifts)
    .leftJoin(giftLinks, and(eq(giftLinks.giftId, gifts.id), eq(giftLinks.token, gifts.token)))
    .where(and(eq(gifts.token, token), eq(gifts.status, "published")))
    .limit(1);
  if (!gift) return { ok: false, error: NOT_FOUND };
  if (gift.linkId && (!gift.linkActive || (gift.linkExpiresAt && gift.linkExpiresAt.getTime() <= Date.now()))) {
    return { ok: false, error: NOT_FOUND };
  }
  if (!gift.openedAt) return { ok: false, error: "افتح الهدية الأول." };

  const cleanReply = String(reply ?? "").trim().slice(0, 280);
  await db
    .update(gifts)
    .set({ reaction, reply: cleanReply, repliedAt: new Date(), updatedAt: new Date() })
    .where(eq(gifts.id, gift.id));
  refresh();
  return { ok: true };
}

export async function deleteGiftAction(id: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول." };
  if (!UUID_PATTERN.test(id)) return { ok: false, error: NOT_FOUND };
  const rows = await db
    .delete(gifts)
    .where(and(eq(gifts.id, id), eq(gifts.userId, user.id)))
    .returning({ id: gifts.id, token: gifts.token });
  if (!rows.length) return { ok: false, error: NOT_FOUND };
  refresh(rows[0].token);
  return { ok: true };
}
