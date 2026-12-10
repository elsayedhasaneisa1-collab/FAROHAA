// NOTE: This is a server-only DOMAIN SERVICE (database transactions + money
// rules). It must NOT carry a "use server" directive: its functions trust the
// caller, and each exported action module under src/app/**/actions.ts performs
// the authentication/authorization check before invoking these helpers.

import { and, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  commissions,
  couponUsages,
  coupons,
  orderItems,
  orders,
  productReviews,
  products,
  sellerWallets,
  sellers,
  stores,
  walletTransactions,
  withdrawalRequests,
  type Coupon,
} from "@/db/schema";
import {
  makeOrderNumber,
  splitCommission,
} from "@/lib/marketplace/format";
import {
  getMarketplaceSettings,
  getPlatformCommissionBps,
  resolveCommissionBps,
} from "@/lib/marketplace/access";

// =============================================================================
// Marketplace domain service — ALL money/commission/wallet mutations happen
// here, server-side, inside DB transactions. Client actions only orchestrate
// auth + input validation and call these functions.
// =============================================================================

export type CouponQuote = {
  coupon: Coupon;
  eligibleCents: number;
  discountCents: number;
};

type CouponItem = {
  productId: string;
  sellerId: string;
  categoryId?: string | null;
  amountCents: number;
};

/** Validates a coupon server-side and computes the discount for the cart. */
export async function quoteCoupon(input: {
  code: string;
  userId: string;
  sellerId?: string | null;
  items: CouponItem[];
}): Promise<{ ok: true; quote: CouponQuote } | { ok: false; error: string }> {
  const code = input.code.trim().toUpperCase();
  if (!code) return { ok: false, error: "أدخل كود الكوبون" };

  const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
  if (!coupon || coupon.status !== "active") return { ok: false, error: "الكوبون غير صالح أو موقوف" };

  const now = new Date();
  if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime())
    return { ok: false, error: "لم يبدأ مفعول هذا الكوبون بعد" };
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= now.getTime())
    return { ok: false, error: "انتهت صلاحية هذا الكوبون" };
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit)
    return { ok: false, error: "استُهلك هذا الكوبون بالكامل" };

  const usageRows = await db
    .select({ value: count() })
    .from(couponUsages)
    .where(and(eq(couponUsages.couponId, coupon.id), eq(couponUsages.userId, input.userId)));
  const usedByUser = Number(usageRows[0]?.value ?? 0);
  if (coupon.perUserLimit > 0 && usedByUser >= coupon.perUserLimit)
    return { ok: false, error: "استخدمت هذا الكوبون من قبل" };

  const restrictedProducts = Array.isArray(coupon.productIds) ? coupon.productIds : [];
  const restrictedCategories = Array.isArray(coupon.categoryIds) ? coupon.categoryIds : [];

  const eligible = input.items.filter((item) => {
    if (coupon.scope === "seller" && coupon.sellerId !== item.sellerId) return false;
    if (restrictedProducts.length > 0 && !restrictedProducts.includes(item.productId)) return false;
    if (restrictedCategories.length > 0 && !restrictedCategories.includes(item.categoryId ?? "")) return false;
    return true;
  });

  const eligibleCents = eligible.reduce((sum, item) => sum + Math.max(0, item.amountCents), 0);
  if (eligibleCents <= 0)
    return { ok: false, error: "هذا الكوبون لا ينطبق على المنتجات في طلبك" };
  if (coupon.minPurchaseCents > 0 && eligibleCents < coupon.minPurchaseCents)
    return {
      ok: false,
      error: `الحد الأدنى لاستخدام الكوبون ${(coupon.minPurchaseCents / 100).toLocaleString("en-US")} ج.م`,
    };

  let discountCents = 0;
  if (coupon.discountType === "percent") {
    discountCents = Math.round((eligibleCents * Math.min(100, Math.max(0, coupon.discountValue))) / 100);
    if (coupon.maxDiscountCents > 0) discountCents = Math.min(discountCents, coupon.maxDiscountCents);
  } else {
    discountCents = Math.min(Math.max(0, coupon.discountValue), eligibleCents);
  }
  discountCents = Math.min(discountCents, eligibleCents);
  if (discountCents <= 0) return { ok: false, error: "قيمة الخصم غير صالحة" };

  return { ok: true, quote: { coupon, eligibleCents, discountCents } };
}

// ---------------------------------------------------------------------------
// Checkout — creates a pending marketplace order. Payment is NOT considered
// received until the owner manually approves the uploaded proof.
// ---------------------------------------------------------------------------

export type CreateOrderInput = {
  userId: string;
  productId: string;
  buyerName: string;
  buyerPhone: string;
  customization: Record<string, unknown>;
  designSelection?: Record<string, unknown>;
  couponCode?: string;
};

export async function createMarketplaceOrder(
  input: CreateOrderInput,
): Promise<{ ok: true; orderId: string; orderNumber: string; totalCents: number } | { ok: false; error: string }> {
  const [product] = await db.select().from(products).where(eq(products.id, input.productId)).limit(1);
  if (!product || product.status !== "approved" || !product.isActive)
    return { ok: false, error: "المنتج غير متاح للشراء حالياً" };

  const [seller] = await db.select().from(sellers).where(eq(sellers.id, product.sellerId)).limit(1);
  if (!seller || seller.status !== "approved") return { ok: false, error: "متجر البائع غير متاح" };
  const [store] = await db.select().from(stores).where(eq(stores.id, product.storeId)).limit(1);
  if (!store || !store.isActive) return { ok: false, error: "المتجر غير متاح" };

  const now = new Date();
  const hasOffer =
    product.discountPriceCents > 0 &&
    product.discountPriceCents < product.priceCents &&
    (!product.saleEndsAt || product.saleEndsAt.getTime() > now.getTime());
  const unitPriceCents = hasOffer ? product.discountPriceCents : product.priceCents;
  if (unitPriceCents <= 0) return { ok: false, error: "سعر المنتج غير صالح" };

  const buyerName = input.buyerName.trim().slice(0, 120);
  const buyerPhone = input.buyerPhone.trim().slice(0, 30);
  if (buyerName.length < 2) return { ok: false, error: "اكتب اسم المستلم/المشتري" };
  if (buyerPhone.replace(/\D/g, "").length < 8) return { ok: false, error: "اكتب رقم هاتف صحيح للتواصل والتسليم" };

  let couponQuote: CouponQuote | null = null;
  if (input.couponCode && input.couponCode.trim()) {
    const quote = await quoteCoupon({
      code: input.couponCode,
      userId: input.userId,
      items: [
        {
          productId: product.id,
          sellerId: product.sellerId,
          categoryId: product.categoryId,
          amountCents: unitPriceCents,
        },
      ],
    });
    if (!quote.ok) return { ok: false, error: quote.error };
    couponQuote = quote.quote;
  }

  const discountCents = couponQuote?.discountCents ?? 0;
  const totalCents = Math.max(0, unitPriceCents - discountCents);
  const orderNumber = makeOrderNumber();

  try {
    const orderId = await db.transaction(async (tx) => {
      // Atomic coupon consumption guard (usage limit).
      if (couponQuote) {
        const limit = couponQuote.coupon.usageLimit;
        const consumed = await tx
          .update(coupons)
          .set({ usedCount: sql`${coupons.usedCount} + 1`, updatedAt: now })
          .where(
            and(
              eq(coupons.id, couponQuote.coupon.id),
              eq(coupons.status, "active"),
              limit != null ? sql`${coupons.usedCount} < ${limit}` : undefined,
            ),
          )
          .returning({ id: coupons.id });
        if (consumed.length === 0) throw new Error("COUPON_EXHAUSTED");
      }

      const insertedOrders = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: input.userId,
          status: "pending",
          source: "marketplace",
          sellerId: seller.id,
          subtotalCents: unitPriceCents,
          discountCents,
          totalCents,
          currency: product.currency || "EGP",
          buyerName,
          buyerPhone,
          couponId: couponQuote?.coupon.id ?? null,
          couponCode: couponQuote?.coupon.code ?? "",
          paymentMethod: "manual",
          metadata: {
            productTitle: product.title,
            storeName: store.name,
            customization: input.customization,
          },
        })
        .returning({ id: orders.id });

      const orderId = insertedOrders[0]?.id;
      if (!orderId) throw new Error("ORDER_INSERT_FAILED");

      await tx.insert(orderItems).values({
        orderId,
        itemType: "marketplace_product",
        productId: product.id,
        sellerId: seller.id,
        storeId: store.id,
        productSlug: product.slug,
        title: product.title,
        quantity: 1,
        unitPriceCents,
        totalCents: unitPriceCents,
        customization: input.customization,
        designSelection: input.designSelection ?? {},
      });

      if (couponQuote) {
        await tx.insert(couponUsages).values({
          couponId: couponQuote.coupon.id,
          orderId,
          userId: input.userId,
          sellerId: couponQuote.coupon.scope === "seller" ? couponQuote.coupon.sellerId : seller.id,
          discountCents,
        });
      }

      return orderId;
    });

    return { ok: true, orderId, orderNumber, totalCents };
  } catch (error) {
    if (error instanceof Error && error.message === "COUPON_EXHAUSTED") {
      return { ok: false, error: "عذراً، الكوبون استُهلك للتو. جرّب كوبوناً آخر" };
    }
    throw error;
  }
}

/** Buyer uploads a payment screenshot. This never marks the order paid. */
export async function attachPaymentProof(input: {
  orderId: string;
  userId: string;
  proofUrl: string;
  note?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [order] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!order || order.userId !== input.userId) return { ok: false, error: "الطلب غير موجود" };
  if (order.status !== "pending") return { ok: false, error: "لا يمكن تعديل إثبات الدفع لهذا الطلب" };
  if (!input.proofUrl) return { ok: false, error: "ارفع صورة الإيصال أولاً" };

  await db
    .update(orders)
    .set({
      paymentProofUrl: input.proofUrl,
      paymentProofNote: (input.note ?? "").slice(0, 500),
      updatedAt: new Date(),
    })
    .where(eq(orders.id, order.id));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Owner payment approval -> commission + seller pending earnings are recorded
// atomically. This is the ONLY entry point that creates commission rows.
// ---------------------------------------------------------------------------

export async function approveOrderPayment(
  orderId: string,
  adminId: string,
): Promise<{ ok: true; commissions: number } | { ok: false; error: string }> {
  const settings = await getMarketplaceSettings();
  const platformBps = await getPlatformCommissionBps();

  try {
    const commissionCount = await db.transaction(async (tx) => {
      const locked = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
      const order = locked[0];
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.status !== "pending") throw new Error("ORDER_NOT_PENDING");

      await tx
        .update(orders)
        .set({
          status: "paid",
          paidAt: new Date(),
          paymentReviewedBy: adminId,
          paymentReviewedAt: new Date(),
          adminNote: order.adminNote || "تم تأكيد التحويل يدوياً من المالك",
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      const marketplaceItems = items.filter((item) => item.productId && item.sellerId);
      // Commission is calculated on the ACTUAL captured amount (order total after
      // coupons), allocated across marketplace items by their gross weight.
      const itemsGrossTotal = marketplaceItems.reduce((sum, item) => sum + Math.max(0, item.totalCents), 0);
      let count = 0;

      for (const item of marketplaceItems) {
        const sellerId = item.sellerId as string;
        const [seller] = await tx.select().from(sellers).where(eq(sellers.id, sellerId)).limit(1);
        if (!seller) continue;
        const bps = resolveCommissionBps(seller, platformBps);
        const gross =
          marketplaceItems.length === 1 || itemsGrossTotal === 0
            ? Math.max(0, order.totalCents)
            : Math.round((Math.max(0, order.totalCents) * Math.max(0, item.totalCents)) / itemsGrossTotal);
        const split = splitCommission(gross, bps);

        await tx
          .update(orderItems)
          .set({
            commissionRateBps: split.commissionBps,
            platformCommissionCents: split.platformFeeCents,
            sellerEarningsCents: split.sellerEarningsCents,
          })
          .where(eq(orderItems.id, item.id));

        const [existingCommission] = await tx
          .select({ id: commissions.id })
          .from(commissions)
          .where(eq(commissions.orderItemId, item.id))
          .limit(1);
        if (!existingCommission) {
          await tx.insert(commissions).values({
            orderId: order.id,
            orderItemId: item.id,
            sellerId,
            grossCents: gross,
            commissionRateBps: split.commissionBps,
            platformFeeCents: split.platformFeeCents,
            sellerEarningsCents: split.sellerEarningsCents,
            status: "recorded",
          });
        }

        // Ensure wallet exists.
        await tx
          .insert(sellerWallets)
          .values({ sellerId })
          .onConflictDoNothing({ target: sellerWallets.sellerId });

        const walletRows = await tx
          .update(sellerWallets)
          .set({
            pendingCents: sql`${sellerWallets.pendingCents} + ${split.sellerEarningsCents}`,
            totalEarnedCents: sql`${sellerWallets.totalEarnedCents} + ${split.sellerEarningsCents}`,
            totalCommissionCents: sql`${sellerWallets.totalCommissionCents} + ${split.platformFeeCents}`,
            updatedAt: new Date(),
          })
          .where(eq(sellerWallets.sellerId, sellerId))
          .returning();
        const wallet = walletRows[0];

        await tx.insert(walletTransactions).values({
          walletId: wallet?.id ?? (
            await tx.select().from(sellerWallets).where(eq(sellerWallets.sellerId, sellerId)).limit(1)
          )[0]!.id,
          sellerId,
          type: "order_earning_pending",
          direction: "credit",
          amountCents: split.sellerEarningsCents,
          balancePendingAfterCents: wallet?.pendingCents ?? 0,
          note: `أرباح طلب ${order.orderNumber} — معلقة حتى التسليم`,
          createdBy: adminId,
        });

        await tx
          .update(sellers)
          .set({
            totalSalesCents: sql`${sellers.totalSalesCents} + ${gross}`,
            totalOrders: sql`${sellers.totalOrders} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(sellers.id, sellerId));

        if (item.productId) {
          await tx
            .update(products)
            .set({ salesCount: sql`${products.salesCount} + 1`, updatedAt: new Date() })
            .where(eq(products.id, item.productId));
        }
        count += 1;
      }

      return count;
    });
    return { ok: true, commissions: commissionCount };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") return { ok: false, error: "الطلب غير موجود" };
      if (error.message === "ORDER_NOT_PENDING") return { ok: false, error: "هذا الطلب تمت مراجعته بالفعل" };
    }
    throw error;
  }
}

/** Owner rejects a pending payment proof -> order cancelled, coupon released. */
export async function rejectOrderPayment(
  orderId: string,
  adminId: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await db.transaction(async (tx) => {
      const locked = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
      const order = locked[0];
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.status !== "pending") throw new Error("ORDER_NOT_PENDING");

      await tx
        .update(orders)
        .set({
          status: "cancelled",
          adminNote: reason.slice(0, 500) || "تم رفض إثبات الدفع من المالك",
          paymentReviewedBy: adminId,
          paymentReviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      if (order.couponId) {
        await tx
          .update(coupons)
          .set({ usedCount: sql`greatest(${coupons.usedCount} - 1, 0)`, updatedAt: new Date() })
          .where(eq(coupons.id, order.couponId));
        await tx.delete(couponUsages).where(eq(couponUsages.orderId, order.id));
      }
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") return { ok: false, error: "الطلب غير موجود" };
      if (error.message === "ORDER_NOT_PENDING") return { ok: false, error: "هذا الطلب تمت مراجعته بالفعل" };
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Seller fulfillment: delivering an item releases its pending earnings to the
// available wallet balance (server-side settlement).
// ---------------------------------------------------------------------------

export async function deliverOrderItem(input: {
  orderItemId: string;
  sellerId: string;
  deliveryNote?: string;
  giftToken?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [item] = await db.select().from(orderItems).where(eq(orderItems.id, input.orderItemId)).limit(1);
  if (!item || item.sellerId !== input.sellerId) return { ok: false, error: "عنصر الطلب غير موجود أو غير تابع لمتجرك" };
  if (item.deliveryStatus === "delivered") return { ok: false, error: "تم تسليم هذا العنصر بالفعل" };

  const [order] = await db.select().from(orders).where(eq(orders.id, item.orderId)).limit(1);
  if (!order || order.status !== "paid") return { ok: false, error: "لا يمكن التسليم قبل تأكيد المالك للدفع" };

  const earnings = item.sellerEarningsCents;

  await db.transaction(async (tx) => {
    await tx
      .update(orderItems)
      .set({
        deliveryStatus: "delivered",
        deliveredAt: new Date(),
        deliveryNote: (input.deliveryNote ?? "").slice(0, 1000),
        giftToken: (input.giftToken ?? "").slice(0, 120),
      })
      .where(eq(orderItems.id, item.id));

    await tx
      .update(commissions)
      .set({ status: "settled" })
      .where(eq(commissions.orderItemId, item.id));

    if (earnings > 0) {
      await tx
        .insert(sellerWallets)
        .values({ sellerId: input.sellerId })
        .onConflictDoNothing({ target: sellerWallets.sellerId });

      const walletRows = await tx
        .update(sellerWallets)
        .set({
          pendingCents: sql`greatest(${sellerWallets.pendingCents} - ${earnings}, 0)`,
          availableCents: sql`${sellerWallets.availableCents} + ${earnings}`,
          updatedAt: new Date(),
        })
        .where(eq(sellerWallets.sellerId, input.sellerId))
        .returning();
      const wallet = walletRows[0];

      await tx.insert(walletTransactions).values({
        walletId: wallet!.id,
        sellerId: input.sellerId,
        type: "earning_settled",
        direction: "credit",
        amountCents: earnings,
        balanceAvailableAfterCents: wallet!.availableCents,
        balancePendingAfterCents: wallet!.pendingCents,
        refType: "order_item",
        refId: item.id,
        note: `تسليم الطلب ${order.orderNumber} — أرباح متاحة للسحب`,
      });
    }
  });

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Withdrawals — seller request only moves available -> held. The owner reviews
// and records the manual transfer (paid) or rejects (refund to available).
// ---------------------------------------------------------------------------

export async function requestWithdrawal(input: {
  sellerId: string;
  amountCents: number;
  method: string;
  accountDetails: string;
  accountName: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const settings = await getMarketplaceSettings();
  const minCents = Math.round(settings.minWithdrawalEgp * 100);
  if (!Number.isInteger(input.amountCents) || input.amountCents < minCents)
    return { ok: false, error: `الحد الأدنى للسحب ${settings.minWithdrawalEgp} ج.م` };
  if (input.accountDetails.trim().length < 3) return { ok: false, error: "اكتب بيانات حساب التحويل (رقم/محفظة/آيبان)" };

  await db
    .insert(sellerWallets)
    .values({ sellerId: input.sellerId })
    .onConflictDoNothing({ target: sellerWallets.sellerId });

  try {
    const id = await db.transaction(async (tx) => {
      const walletRows = await tx
        .update(sellerWallets)
        .set({
          availableCents: sql`${sellerWallets.availableCents} - ${input.amountCents}`,
          heldCents: sql`${sellerWallets.heldCents} + ${input.amountCents}`,
          updatedAt: new Date(),
        })
        .where(and(eq(sellerWallets.sellerId, input.sellerId), sql`${sellerWallets.availableCents} >= ${input.amountCents}`))
        .returning();
      const wallet = walletRows[0];
      if (!wallet) throw new Error("INSUFFICIENT_AVAILABLE");

      const inserted = await tx
        .insert(withdrawalRequests)
        .values({
          sellerId: input.sellerId,
          walletId: wallet.id,
          amountCents: input.amountCents,
          method: input.method,
          accountDetails: input.accountDetails.trim().slice(0, 200),
          accountName: input.accountName.trim().slice(0, 120),
          status: "pending",
        })
        .returning({ id: withdrawalRequests.id });

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        sellerId: input.sellerId,
        type: "withdrawal_hold",
        direction: "debit",
        amountCents: input.amountCents,
        balanceAvailableAfterCents: wallet.availableCents,
        balancePendingAfterCents: wallet.pendingCents,
        refType: "withdrawal_request",
        refId: inserted[0]!.id,
        note: "طلب سحب أرباح — المبلغ محجوز حتى مراجعة المالك",
      });

      return inserted[0]!.id;
    });
    return { ok: true, id };
  } catch (error) {
    if (error instanceof Error && error.message === "INSUFFICIENT_AVAILABLE")
      return { ok: false, error: "رصيدك المتاح غير كافٍ لهذا المبلغ" };
    throw error;
  }
}

export async function reviewWithdrawal(input: {
  withdrawalId: string;
  adminId: string;
  decision: "paid" | "rejected";
  adminNote?: string;
  transferReference?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(withdrawalRequests)
        .where(eq(withdrawalRequests.id, input.withdrawalId))
        .for("update");
      const request = rows[0];
      if (!request) throw new Error("NOT_FOUND");
      if (request.status !== "pending") throw new Error("ALREADY_REVIEWED");

      const now = new Date();
      if (input.decision === "paid") {
        await tx
          .update(withdrawalRequests)
          .set({
            status: "paid",
            adminNote: (input.adminNote ?? "").slice(0, 500),
            transferReference: (input.transferReference ?? "").slice(0, 120),
            reviewedBy: input.adminId,
            reviewedAt: now,
          })
          .where(eq(withdrawalRequests.id, request.id));

        const walletRows = await tx
          .update(sellerWallets)
          .set({
            heldCents: sql`greatest(${sellerWallets.heldCents} - ${request.amountCents}, 0)`,
            withdrawnCents: sql`${sellerWallets.withdrawnCents} + ${request.amountCents}`,
            updatedAt: now,
          })
          .where(eq(sellerWallets.id, request.walletId))
          .returning();

        await tx.insert(walletTransactions).values({
          walletId: request.walletId,
          sellerId: request.sellerId,
          type: "withdrawal_paid",
          direction: "debit",
          amountCents: request.amountCents,
          balanceAvailableAfterCents: walletRows[0]?.availableCents ?? 0,
          note: `تم تحويل السحب يدوياً${input.transferReference ? ` — مرجع: ${input.transferReference}` : ""}`,
          createdBy: input.adminId,
        });
      } else {
        await tx
          .update(withdrawalRequests)
          .set({
            status: "rejected",
            adminNote: (input.adminNote ?? "تم رفض الطلب وإعادة المبلغ للرصيد المتاح").slice(0, 500),
            reviewedBy: input.adminId,
            reviewedAt: now,
          })
          .where(eq(withdrawalRequests.id, request.id));

        const walletRows = await tx
          .update(sellerWallets)
          .set({
            heldCents: sql`greatest(${sellerWallets.heldCents} - ${request.amountCents}, 0)`,
            availableCents: sql`${sellerWallets.availableCents} + ${request.amountCents}`,
            updatedAt: now,
          })
          .where(eq(sellerWallets.id, request.walletId))
          .returning();

        await tx.insert(walletTransactions).values({
          walletId: request.walletId,
          sellerId: request.sellerId,
          type: "withdrawal_refund",
          direction: "credit",
          amountCents: request.amountCents,
          balanceAvailableAfterCents: walletRows[0]?.availableCents ?? 0,
          note: "رفض طلب السحب — أُعيد المبلغ إلى الرصيد المتاح",
          createdBy: input.adminId,
        });
      }
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") return { ok: false, error: "طلب السحب غير موجود" };
      if (error.message === "ALREADY_REVIEWED") return { ok: false, error: "تمت مراجعة هذا الطلب بالفعل" };
    }
    throw error;
  }
}

/** Owner manual settlement / adjustment to a seller wallet. */
export async function adminAdjustWallet(input: {
  sellerId: string;
  amountCents: number; // signed
  note: string;
  adminId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!Number.isInteger(input.amountCents) || input.amountCents === 0)
    return { ok: false, error: "أدخل مبلغاً غير صفري بالجنيه" };
  if (!input.note.trim()) return { ok: false, error: "اكتب سبب التسوية اليدوية" };

  await db
    .insert(sellerWallets)
    .values({ sellerId: input.sellerId })
    .onConflictDoNothing({ target: sellerWallets.sellerId });

  try {
    await db.transaction(async (tx) => {
      if (input.amountCents > 0) {
        await tx
          .update(sellerWallets)
          .set({ availableCents: sql`${sellerWallets.availableCents} + ${input.amountCents}`, updatedAt: new Date() })
          .where(eq(sellerWallets.sellerId, input.sellerId));
      } else {
        const debit = -input.amountCents;
        const rows = await tx
          .update(sellerWallets)
          .set({ availableCents: sql`${sellerWallets.availableCents} - ${debit}`, updatedAt: new Date() })
          .where(and(eq(sellerWallets.sellerId, input.sellerId), sql`${sellerWallets.availableCents} >= ${debit}`))
          .returning({ id: sellerWallets.id });
        if (rows.length === 0) throw new Error("NEGATIVE_WALLET");
      }

      const [wallet] = await tx.select().from(sellerWallets).where(eq(sellerWallets.sellerId, input.sellerId)).limit(1);
      await tx.insert(walletTransactions).values({
        walletId: wallet!.id,
        sellerId: input.sellerId,
        type: "manual_adjustment",
        direction: input.amountCents > 0 ? "credit" : "debit",
        amountCents: Math.abs(input.amountCents),
        balanceAvailableAfterCents: wallet!.availableCents,
        balancePendingAfterCents: wallet!.pendingCents,
        note: input.note.trim().slice(0, 500),
        createdBy: input.adminId,
      });
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message === "NEGATIVE_WALLET")
      return { ok: false, error: "لا يمكن الخصم: الرصيد المتاح غير كافٍ" };
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Ratings aggregation (server-side only).
// ---------------------------------------------------------------------------

export async function recomputeRatings(productId: string, sellerId: string): Promise<void> {
  const productStats = await db
    .select({ avg: sql<string | null>`avg(${productReviews.rating})`, total: count() })
    .from(productReviews)
    .where(and(eq(productReviews.productId, productId), eq(productReviews.isVisible, true)));
  const pAvg = Math.round(Number(productStats[0]?.avg ?? 0) * 100);
  const pCount = Number(productStats[0]?.total ?? 0);
  await db
    .update(products)
    .set({ ratingAvg: pAvg, reviewsCount: pCount, updatedAt: new Date() })
    .where(eq(products.id, productId));

  const sellerStats = await db
    .select({ avg: sql<string | null>`avg(${productReviews.rating})`, total: count() })
    .from(productReviews)
    .where(and(eq(productReviews.sellerId, sellerId), eq(productReviews.isVisible, true)));
  const sAvg = Math.round(Number(sellerStats[0]?.avg ?? 0) * 100);
  const sCount = Number(sellerStats[0]?.total ?? 0);
  await db.update(sellers).set({ ratingAvg: sAvg, reviewsCount: sCount, updatedAt: new Date() }).where(eq(sellers.id, sellerId));
  await db.update(stores).set({ ratingAvg: sAvg, reviewsCount: sCount, updatedAt: new Date() }).where(eq(stores.sellerId, sellerId));
}

export async function recomputeStoreCatalogStats(storeId: string): Promise<void> {
  const rows = await db
    .select({ total: count() })
    .from(products)
    .where(and(eq(products.storeId, storeId), eq(products.status, "approved"), eq(products.isActive, true)));
  await db.update(stores).set({ productsCount: Number(rows[0]?.total ?? 0), updatedAt: new Date() }).where(eq(stores.id, storeId));
}
