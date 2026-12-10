import { headers } from "next/headers";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import {
  commercialLibraries,
  giftLinks,
  gifts,
  orderItems,
  orders,
  templateCategories,
  templates,
  userEntitlements,
  type Gift,
} from "@/db/schema";
import { TEMPLATES, isTemplateId, type EffectId, type GiftTemplate } from "@/lib/templates";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

export async function getAppOrigin(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000").split(",")[0].trim();
  const proto = (h.get("x-forwarded-proto") ?? "http").split(",")[0].trim();
  return `${proto}://${host}`;
}

/**
 * Fetches active template definitions from PostgreSQL/Supabase and maps them onto the
 * existing GiftTemplate shape used by GiftBuilder. The code fallback is used only
 * when the catalog is empty or unavailable; new built-ins are added through SQL seed migrations.
 */
export async function getActiveTemplates(): Promise<GiftTemplate[]> {
  try {
    const rows = await db
      .select({
        template: templates,
        categoryName: templateCategories.nameAr,
      })
      .from(templates)
      .leftJoin(templateCategories, eq(templates.categoryId, templateCategories.id))
      .where(eq(templates.isActive, true))
      .orderBy(asc(templates.sortOrder), asc(templates.createdAt));

    if (rows.length === 0) return TEMPLATES;

    const validEffects = new Set<EffectId>(["confetti", "hearts", "stars"]);
    const mapped: GiftTemplate[] = [];

    for (const { template: row } of rows) {
      if (!isTemplateId(row.id)) continue;
      const fallback = TEMPLATES.find((t) => t.id === row.id);
      const effect: EffectId = validEffects.has(row.defaultEffect as EffectId)
        ? (row.defaultEffect as EffectId)
        : (fallback?.effect ?? "confetti");

      mapped.push({
        id: row.id,
        name: row.name || fallback?.name || row.id,
        tagline: row.tagline || fallback?.tagline || "",
        description: row.description || fallback?.description || "",
        emoji: row.emoji || fallback?.emoji || "🎁",
        occasion: row.occasion || fallback?.occasion || "مفاجأة",
        effect,
        pageBg: row.pageBg || fallback?.pageBg || "#F6F1E7",
        primary: row.primaryColor || fallback?.primary || "#FF5A36",
        accent: row.accentColor || fallback?.accent || "#D9FF4F",
        soft: row.softColor || fallback?.soft || "#FFFFFF",
        features: Array.isArray(row.features) && row.features.length > 0 ? row.features : (fallback?.features ?? []),
        closedCta: row.closedCta || fallback?.closedCta || "افتح هديتك",
        stageHint: row.stageHint || fallback?.stageHint || "دوس على الهدية",
      });
    }

    return mapped.length > 0 ? mapped : TEMPLATES;
  } catch {
    return TEMPLATES;
  }
}

/**
 * Loads a published gift by its private token, ensuring its published link
 * is active and not expired.
 */
export async function getPublishedGiftByToken(token: string): Promise<Gift | null> {
  if (!TOKEN_PATTERN.test(token)) return null;

  const [row] = await db
    .select({
      gift: gifts,
      linkId: giftLinks.id,
      linkActive: giftLinks.isActive,
      linkExpiresAt: giftLinks.expiresAt,
    })
    .from(gifts)
    .leftJoin(giftLinks, and(eq(giftLinks.giftId, gifts.id), eq(giftLinks.token, gifts.token)))
    .where(and(eq(gifts.token, token), eq(gifts.status, "published")))
    .limit(1);

  if (!row) return null;
  if (row.linkId) {
    if (!row.linkActive) return null;
    if (row.linkExpiresAt && row.linkExpiresAt.getTime() <= Date.now()) return null;
  }
  return row.gift;
}

/** Lists strictly the specified user's own orders and their line items. */
export async function getUserOrders(userId: string) {
  const userOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(100);

  if (userOrders.length === 0) return [];

  const orderIds = userOrders.map((o) => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));

  return userOrders.map((order) => ({
    ...order,
    items: items.filter((item) => item.orderId === order.id),
  }));
}

/** Lists strictly the specified user's active template/library entitlements. */
export async function getUserEntitlements(userId: string) {
  const rows = await db
    .select()
    .from(userEntitlements)
    .where(eq(userEntitlements.userId, userId))
    .orderBy(desc(userEntitlements.createdAt));

  const now = Date.now();
  return rows.filter((row) => !row.expiresAt || row.expiresAt.getTime() > now);
}

/** Lists public active commercial libraries, plus libraries owned by userId when supplied. */
export async function getAccessibleCommercialLibraries(userId?: string) {
  const publicClause = and(eq(commercialLibraries.isPublic, true), eq(commercialLibraries.isActive, true));
  const whereClause = userId ? or(publicClause, eq(commercialLibraries.ownerId, userId)) : publicClause;

  return db
    .select()
    .from(commercialLibraries)
    .where(whereClause)
    .orderBy(desc(commercialLibraries.createdAt))
    .limit(100);
}
