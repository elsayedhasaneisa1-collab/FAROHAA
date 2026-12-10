import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  couponUsages,
  coupons,
  orders,
  platformSettings,
  sellers,
  stores,
  type Coupon,
  type Product,
  type Seller,
  type Store,
  type User,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

// ---------------------------------------------------------------------------
// Money helpers (integer cents / piasters)
// ---------------------------------------------------------------------------
export function formatMoney(cents: number | null | undefined, currency = "EGP"): string {
  const value = (cents ?? 0) / 100;
  const formatted = new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
  return currency === "EGP" ? `${formatted} ج.م` : `${formatted} ${currency}`;
}

/** Parses "200", "199.5" → cents. Returns null for invalid / negative values. */
export function parseMoneyToCents(raw: unknown): number | null {
  const text = String(raw ?? "").trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(",", ".");
  if (!text) return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

export function bpsToPercent(bps: number): string {
  return `${(bps / 100).toLocaleString("ar-EG", { maximumFractionDigits: 2 })}%`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Platform settings
// ---------------------------------------------------------------------------
export type MarketSettings = {
  defaultCommissionBps: number;
  earningsHoldDays: number;
  minWithdrawalCents: number;
  paymentInstructions: string;
};

export const DEFAULT_MARKET_SETTINGS: MarketSettings = {
  defaultCommissionBps: 1500,
  earningsHoldDays: 7,
  minWithdrawalCents: 10000,
  paymentInstructions:
    "حوّل المبلغ على InstaPay أو فودافون كاش ثم اكتب رقم العملية في الطلب. لا يتم تأكيد الطلب إلا بعد مراجعة الإدارة لاستلام المبلغ فعلياً.",
};

export async function getMarketSettings(): Promise<MarketSettings> {
  const rows = await db
    .select()
    .from(platformSettings)
    .where(inArray(platformSettings.key, ["default_commission_bps", "earnings_hold_days", "min_withdrawal_cents", "payment_instructions"]));
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (key: string, fallback: number, min: number, max: number) => {
    const v = Number(map.get(key));
    return Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : fallback;
  };
  const instructions = map.get("payment_instructions");
  return {
    defaultCommissionBps: num("default_commission_bps", DEFAULT_MARKET_SETTINGS.defaultCommissionBps, 0, 10000),
    earningsHoldDays: num("earnings_hold_days", DEFAULT_MARKET_SETTINGS.earningsHoldDays, 0, 90),
    minWithdrawalCents: num("min_withdrawal_cents", DEFAULT_MARKET_SETTINGS.minWithdrawalCents, 0, 100_000_00),
    paymentInstructions:
      typeof instructions === "string" && instructions.trim() ? instructions : DEFAULT_MARKET_SETTINGS.paymentInstructions,
  };
}

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------
type PriceFields = Pick<Product, "priceCents" | "salePriceCents" | "saleStartsAt" | "saleEndsAt">;

export function isSaleActive(p: PriceFields, now = new Date()): boolean {
  if (p.salePriceCents == null || p.salePriceCents >= p.priceCents) return false;
  if (p.saleStartsAt && p.saleStartsAt.getTime() > now.getTime()) return false;
  if (p.saleEndsAt && p.saleEndsAt.getTime() <= now.getTime()) return false;
  return true;
}

export function effectivePriceCents(p: PriceFields, now = new Date()): number {
  return isSaleActive(p, now) ? (p.salePriceCents as number) : p.priceCents;
}

/**
 * Server-side revenue split for ONE order item.
 * - Seller coupon: discount is funded by the seller → commission on the paid amount.
 * - Platform coupon: discount is funded by the platform → seller earns on the
 *   full item price, the platform absorbs the discount from its fee.
 */
export function computeSplit(input: { unitCents: number; discountCents: number; couponScope: "platform" | "seller" | null; rateBps: number }) {
  const unit = Math.max(0, Math.round(input.unitCents));
  const discount = Math.min(unit, Math.max(0, Math.round(input.discountCents)));
  const paid = unit - discount;
  const rate = Math.min(10000, Math.max(0, Math.round(input.rateBps)));
  if (input.couponScope === "platform") {
    const sellerNet = unit - Math.round((unit * rate) / 10000);
    const safeSeller = Math.max(0, sellerNet);
    return { unit, discount, paid, rateBps: rate, sellerNetCents: safeSeller, platformFeeCents: paid - safeSeller };
  }
  const platformFee = Math.round((paid * rate) / 10000);
  return { unit, discount, paid, rateBps: rate, platformFeeCents: platformFee, sellerNetCents: paid - platformFee };
}

// ---------------------------------------------------------------------------
// Coupons
// ---------------------------------------------------------------------------
export type CouponCheck =
  | { ok: true; coupon: Coupon; discountCents: number; finalCents: number }
  | { ok: false; error: string };

export function normalizeCouponCode(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 30);
}

/** Validates a coupon for a single product purchase. Never trusts client totals. */
export async function evaluateCoupon(input: {
  code: string;
  userId: string;
  productId: string;
  sellerId: string;
  amountCents: number;
}): Promise<CouponCheck> {
  const code = normalizeCouponCode(input.code);
  if (!code) return { ok: false, error: "اكتب كود الخصم." };
  const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
  if (!coupon || !coupon.isActive) return { ok: false, error: "كود الخصم غير صحيح أو غير مفعل." };
  const now = Date.now();
  if (coupon.startsAt && coupon.startsAt.getTime() > now) return { ok: false, error: "الكوبون لم يبدأ بعد." };
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= now) return { ok: false, error: "انتهت صلاحية الكوبون." };
  if (coupon.scope === "seller" && coupon.sellerId !== input.sellerId) return { ok: false, error: "الكوبون غير صالح لهذا المتجر." };
  if (coupon.productIds.length > 0 && !coupon.productIds.includes(input.productId)) {
    return { ok: false, error: "الكوبون غير صالح لهذا المنتج." };
  }
  if (input.amountCents < coupon.minOrderCents) {
    return { ok: false, error: `الحد الأدنى للشراء بهذا الكوبون ${formatMoney(coupon.minOrderCents)}.` };
  }

  // Count usages attached to non-cancelled orders (reservations + paid).
  const liveStatuses = ["cancelled", "failed", "refunded"] as const;
  const [totals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      mine: sql<number>`count(*) FILTER (WHERE ${couponUsages.userId} = ${input.userId})::int`,
    })
    .from(couponUsages)
    .innerJoin(orders, eq(orders.id, couponUsages.orderId))
    .where(and(eq(couponUsages.couponId, coupon.id), notInArray(orders.status, [...liveStatuses])));
  if (coupon.maxUses != null && (totals?.total ?? 0) >= coupon.maxUses) return { ok: false, error: "تم استهلاك كل استخدامات الكوبون." };
  if ((totals?.mine ?? 0) >= coupon.maxUsesPerUser) return { ok: false, error: "استخدمت هذا الكوبون من قبل." };

  let discount =
    coupon.discountType === "percent" ? Math.round((input.amountCents * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscountCents != null) discount = Math.min(discount, coupon.maxDiscountCents);
  discount = Math.min(discount, input.amountCents);
  return { ok: true, coupon, discountCents: discount, finalCents: input.amountCents - discount };
}

// ---------------------------------------------------------------------------
// Seller access
// ---------------------------------------------------------------------------
export type SellerContext = { user: User; seller: Seller; store: Store };

export async function getSellerContextForUser(userId: string): Promise<{ seller: Seller; store: Store } | null> {
  const [row] = await db
    .select({ seller: sellers, store: stores })
    .from(sellers)
    .innerJoin(stores, eq(stores.sellerId, sellers.id))
    .where(eq(sellers.userId, userId))
    .limit(1);
  return row ?? null;
}

/** Returns the active seller context of the signed-in user, or null. */
export async function getCurrentSeller(): Promise<SellerContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const ctx = await getSellerContextForUser(user.id);
  if (!ctx) return null;
  return { user, ...ctx };
}

/** Throws unless the caller is an ACTIVE seller with an ACTIVE store. */
export async function requireActiveSeller(): Promise<SellerContext> {
  const ctx = await getCurrentSeller();
  if (!ctx) throw new Error("NOT_SELLER");
  if (ctx.seller.status !== "active" || ctx.store.status !== "active") throw new Error("SELLER_SUSPENDED");
  return ctx;
}

export const ORDER_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  pending: { label: "بانتظار الدفع", tone: "bg-peach" },
  under_review: { label: "قيد مراجعة الدفع", tone: "bg-sky" },
  paid: { label: "مدفوع", tone: "bg-mint" },
  completed: { label: "مكتمل", tone: "bg-lime" },
  failed: { label: "مرفوض", tone: "bg-rose" },
  cancelled: { label: "ملغي", tone: "bg-paper-2" },
  refunded: { label: "مسترد", tone: "bg-lilac" },
};

export const PRODUCT_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  draft: { label: "مسودة", tone: "bg-paper-2" },
  pending: { label: "بانتظار الموافقة", tone: "bg-peach" },
  approved: { label: "منشور", tone: "bg-mint" },
  rejected: { label: "مرفوض", tone: "bg-rose" },
  paused: { label: "موقوف", tone: "bg-lilac" },
};

export const WITHDRAWAL_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  pending: { label: "قيد المراجعة", tone: "bg-peach" },
  approved: { label: "تمت الموافقة", tone: "bg-sky" },
  paid: { label: "تم التحويل", tone: "bg-mint" },
  rejected: { label: "مرفوض", tone: "bg-rose" },
};

export function formatDateAr(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(d);
}

/** Recomputes cached rating aggregates for a product and its store. */
export async function refreshRatings(productId: string, storeId: string) {
  await db.execute(sql`
    UPDATE products SET
      rating_count = (SELECT count(*) FROM product_reviews WHERE product_id = ${productId} AND is_visible),
      rating_avg_x100 = COALESCE((SELECT round(avg(rating) * 100) FROM product_reviews WHERE product_id = ${productId} AND is_visible), 0)
    WHERE id = ${productId}`);
  await db.execute(sql`
    UPDATE stores SET
      rating_count = (SELECT count(*) FROM product_reviews WHERE store_id = ${storeId} AND is_visible),
      rating_avg_x100 = COALESCE((SELECT round(avg(rating) * 100) FROM product_reviews WHERE store_id = ${storeId} AND is_visible), 0)
    WHERE id = ${storeId}`);
}

