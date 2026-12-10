"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { orders, orderItems, productReviews } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { attachPaymentProof, createMarketplaceOrder, quoteCoupon, recomputeRatings } from "@/lib/marketplace/service";
import { products } from "@/db/schema";

export type MarketplaceActionResult = { ok: true; orderId?: string; orderNumber?: string } | { ok: false; error: string };
export type CouponPreviewResult =
  | { ok: true; code: string; discountCents: number; eligibleCents: number }
  | { ok: false; error: string };

/** Buyer-facing coupon preview for a single product (session-derived user). */
export async function previewCouponAction(code: string, productId: string): Promise<CouponPreviewResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول لاستخدام الكوبون" };
  const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!product || product.status !== "approved") return { ok: false, error: "المنتج غير متاح" };

  const now = new Date();
  const unit =
    product.discountPriceCents > 0 && product.discountPriceCents < product.priceCents &&
    (!product.saleEndsAt || product.saleEndsAt.getTime() > now.getTime())
      ? product.discountPriceCents
      : product.priceCents;

  const result = await quoteCoupon({
    code,
    userId: user.id,
    items: [{ productId: product.id, sellerId: product.sellerId, categoryId: product.categoryId, amountCents: unit }],
  });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, code: result.quote.coupon.code, discountCents: result.quote.discountCents, eligibleCents: result.quote.eligibleCents };
}

/** Buyer checkout: creates a pending order with server-computed coupon/discount. */
export async function createOrderAction(payload: {
  productId: string;
  buyerName: string;
  buyerPhone: string;
  customization: Record<string, unknown>;
  designSelection?: Record<string, unknown>;
  couponCode?: string;
}): Promise<MarketplaceActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول قبل إتمام الشراء" };

  const result = await createMarketplaceOrder({
    userId: user.id,
    productId: payload.productId,
    buyerName: payload.buyerName,
    buyerPhone: payload.buyerPhone,
    customization: payload.customization ?? {},
    designSelection: payload.designSelection ?? {},
    couponCode: payload.couponCode ?? "",
  });

  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/account/purchases");
  return { ok: true, orderId: result.orderId, orderNumber: result.orderNumber };
}

/** Attaches a payment proof screenshot. Never confirms payment by itself. */
export async function submitProofAction(
  orderId: string,
  proofUrl: string,
  note = "",
): Promise<MarketplaceActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول" };
  const result = await attachPaymentProof({ orderId, userId: user.id, proofUrl, note });
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/account/purchases");
  return { ok: true };
}

/** Verified-purchase review: one review per paid marketplace order item. */
export async function createReviewAction(payload: {
  orderItemId: string;
  rating: number;
  title?: string;
  comment: string;
}): Promise<MarketplaceActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول" };

  const rating = Math.round(Number(payload.rating));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "اختر تقييماً من 1 إلى 5 نجوم" };
  const comment = String(payload.comment ?? "").trim().slice(0, 1200);
  if (comment.length < 3) return { ok: false, error: "اكتب تعليقاً مختصراً (3 أحرف على الأقل)" };

  const [item] = await db
    .select({
      id: orderItems.id,
      orderId: orderItems.orderId,
      productId: orderItems.productId,
      sellerId: orderItems.sellerId,
      userId: orders.userId,
      orderStatus: orders.status,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(eq(orderItems.id, payload.orderItemId))
    .limit(1);

  if (!item || item.userId !== user.id || !item.productId || !item.sellerId)
    return { ok: false, error: "لا يمكنك تقييم هذا العنصر" };
  if (item.orderStatus !== "paid") return { ok: false, error: "يمكن التقييم بعد تأكيد الدفع فقط" };

  const [existing] = await db
    .select({ id: productReviews.id })
    .from(productReviews)
    .where(eq(productReviews.orderItemId, item.id))
    .limit(1);
  if (existing) return { ok: false, error: "قيّمت هذا المنتج من قبل" };

  await db.insert(productReviews).values({
    productId: item.productId,
    userId: user.id,
    sellerId: item.sellerId,
    orderItemId: item.id,
    rating,
    title: String(payload.title ?? "").trim().slice(0, 120),
    comment,
  });

  await recomputeRatings(item.productId, item.sellerId);
  revalidatePath("/marketplace");
  revalidatePath(`/account/orders/${item.orderId}`);
  return { ok: true };
}
