"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  auditLogs,
  coupons,
  platformSettings,
  products,
  sellerApplications,
  sellers,
  stores,
  users,
} from "@/db/schema";
import { requireOwnerUser } from "@/lib/owner";
import {
  adminAdjustWallet,
  approveOrderPayment,
  rejectOrderPayment,
  reviewWithdrawal,
} from "@/lib/marketplace/service";
import { makeSlug, parseEgpToCents, percentToBps } from "@/lib/marketplace/format";

export type OwnerMarketActionResult = { ok: true } | { ok: false; error: string };

async function audit(actorId: string, action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}) {
  await db.insert(auditLogs).values({ actorId, action, entityType, entityId, metadata });
}

// ---------------------------------------------------------------------------
// Seller applications & seller management
// ---------------------------------------------------------------------------

export async function reviewSellerApplicationAction(
  applicationId: string,
  decision: "approved" | "rejected",
  reviewNote = "",
): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح — المالك فقط" };
  }

  const [app] = await db.select().from(sellerApplications).where(eq(sellerApplications.id, applicationId)).limit(1);
  if (!app) return { ok: false, error: "الطلب غير موجود" };
  if (app.status !== "pending") return { ok: false, error: "تمت مراجعة هذا الطلب بالفعل" };

  if (decision === "rejected") {
    await db
      .update(sellerApplications)
      .set({ status: "rejected", reviewNote: reviewNote.slice(0, 600), reviewedBy: owner.id, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(sellerApplications.id, app.id));
    await audit(owner.id, "seller.application_rejected", "seller_application", app.id);
    revalidatePath("/owner/marketplace/sellers");
    return { ok: true };
  }

  // Approve: create seller + independent store + elevate user role, atomically.
  try {
    await db.transaction(async (tx) => {
      await tx
        .update(sellerApplications)
        .set({ status: "approved", reviewNote: reviewNote.slice(0, 600), reviewedBy: owner.id, reviewedAt: new Date(), updatedAt: new Date() })
        .where(eq(sellerApplications.id, app.id));

      const [existingSeller] = await tx.select({ id: sellers.id }).from(sellers).where(eq(sellers.userId, app.userId)).limit(1);
      let sellerId = existingSeller?.id;
      if (!sellerId) {
        const inserted = await tx
          .insert(sellers)
          .values({
            userId: app.userId,
            applicationId: app.id,
            status: "approved",
            displayName: app.storeName,
            phone: app.phone,
          })
          .returning({ id: sellers.id });
        sellerId = inserted[0]!.id;
      } else {
        await tx.update(sellers).set({ status: "approved", applicationId: app.id, updatedAt: new Date() }).where(eq(sellers.id, sellerId));
      }

      const [existingStore] = await tx.select({ id: stores.id }).from(stores).where(eq(stores.sellerId, sellerId)).limit(1);
      if (!existingStore) {
        let slug = app.storeSlug || makeSlug(app.storeName, "store");
        const [slugTaken] = await tx.select({ id: stores.id }).from(stores).where(eq(stores.slug, slug)).limit(1);
        if (slugTaken) slug = makeSlug(app.storeName, "store");
        await tx.insert(stores).values({
          sellerId: sellerId,
          slug,
          name: app.storeName,
          description: app.storeDescription,
          logoUrl: app.logoUrl,
          categoryId: app.categoryId,
          isActive: true,
        });
      }

      await tx.update(users).set({ role: "merchant", updatedAt: new Date() }).where(and(eq(users.id, app.userId), eq(users.role, "user")));
    });

    await audit(owner.id, "seller.approved", "seller_application", app.id, { storeName: app.storeName });
    revalidatePath("/owner/marketplace/sellers");
    revalidatePath("/sell");
    return { ok: true };
  } catch {
    return { ok: false, error: "تعذر اعتماد البائع — تحقق من سلامة البيانات" };
  }
}

export async function setSellerStatusAction(
  sellerId: string,
  status: "approved" | "suspended",
  reason = "",
): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const [seller] = await db.select({ id: sellers.id }).from(sellers).where(eq(sellers.id, sellerId)).limit(1);
  if (!seller) return { ok: false, error: "البائع غير موجود" };

  await db
    .update(sellers)
    .set({ status, suspendedReason: status === "suspended" ? reason.slice(0, 500) : "", updatedAt: new Date() })
    .where(eq(sellers.id, sellerId));
  await db.update(stores).set({ isActive: status === "approved", updatedAt: new Date() }).where(eq(stores.sellerId, sellerId));
  await audit(owner.id, status === "suspended" ? "seller.suspended" : "seller.resumed", "seller", sellerId, { reason });
  revalidatePath("/owner/marketplace/sellers");
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function setSellerCommissionAction(sellerId: string, percentRaw: string): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const [seller] = await db.select({ id: sellers.id }).from(sellers).where(eq(sellers.id, sellerId)).limit(1);
  if (!seller) return { ok: false, error: "البائع غير موجود" };

  const trimmed = String(percentRaw ?? "").trim();
  // Empty = inherit platform default (NULL override).
  const bps = trimmed === "" ? null : percentToBps(Number(trimmed));
  if (bps !== null && (Number.isNaN(Number(trimmed)) || Number(trimmed) < 0 || Number(trimmed) > 90))
    return { ok: false, error: "النسبة لازم تكون بين 0 و 90 أو اتركها فارغة للعمولة العامة" };

  await db.update(sellers).set({ commissionRateBps: bps, updatedAt: new Date() }).where(eq(sellers.id, sellerId));
  await audit(owner.id, "seller.commission_updated", "seller", sellerId, { commissionRateBps: bps });
  revalidatePath("/owner/marketplace/sellers");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Product moderation
// ---------------------------------------------------------------------------

export async function reviewProductAction(
  productId: string,
  decision: "approved" | "rejected" | "archived",
  reason = "",
): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!product) return { ok: false, error: "المنتج غير موجود" };

  if (decision === "approved") {
    await db
      .update(products)
      .set({ status: "approved", rejectionReason: "", isActive: true, publishedAt: product.publishedAt ?? new Date(), updatedAt: new Date() })
      .where(eq(products.id, productId));
  } else if (decision === "rejected") {
    await db
      .update(products)
      .set({ status: "rejected", rejectionReason: reason.slice(0, 600) || "مخالف لسياسات المنصة", isActive: false, updatedAt: new Date() })
      .where(eq(products.id, productId));
  } else {
    await db.update(products).set({ status: "archived", isActive: false, updatedAt: new Date() }).where(eq(products.id, productId));
  }

  // Recompute the store's public product count.
  const countRows = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.storeId, product.storeId), eq(products.status, "approved"), eq(products.isActive, true)));
  await db.update(stores).set({ productsCount: countRows.length, updatedAt: new Date() }).where(eq(stores.id, product.storeId));

  await audit(owner.id, `product.${decision}`, "product", productId, { reason });
  revalidatePath("/owner/marketplace/catalog");
  revalidatePath("/marketplace");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Payments & withdrawals (manual review)
// ---------------------------------------------------------------------------

export async function confirmPaymentAction(orderId: string): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const result = await approveOrderPayment(orderId, owner.id);
  if (!result.ok) return { ok: false, error: result.error };
  await audit(owner.id, "order.payment_confirmed", "order", orderId, { commissions: result.commissions });
  revalidatePath("/owner/marketplace");
  revalidatePath(`/account/orders/${orderId}`);
  return { ok: true };
}

export async function rejectPaymentAction(orderId: string, reason: string): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const result = await rejectOrderPayment(orderId, owner.id, reason);
  if (!result.ok) return { ok: false, error: result.error };
  await audit(owner.id, "order.payment_rejected", "order", orderId, { reason });
  revalidatePath("/owner/marketplace");
  return { ok: true };
}

export async function reviewWithdrawalAction(formData: FormData): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const withdrawalId = String(formData.get("withdrawalId") ?? "");
  const decision = String(formData.get("decision") ?? "") === "paid" ? "paid" : "rejected";
  const adminNote = String(formData.get("adminNote") ?? "");
  const transferReference = String(formData.get("transferReference") ?? "");

  const result = await reviewWithdrawal({ withdrawalId, adminId: owner.id, decision, adminNote, transferReference });
  if (!result.ok) return { ok: false, error: result.error };
  await audit(owner.id, `withdrawal.${decision}`, "withdrawal_request", withdrawalId);
  revalidatePath("/owner/marketplace");
  revalidatePath("/owner/marketplace/sellers");
  return { ok: true };
}

export async function adjustWalletAction(formData: FormData): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const sellerId = String(formData.get("sellerId") ?? "");
  const amountEgp = Number(formData.get("amountEgp"));
  const direction = String(formData.get("direction") ?? "credit");
  const note = String(formData.get("note") ?? "");
  if (!sellerId) return { ok: false, error: "اختر البائع" };
  const amountCents = parseEgpToCents(amountEgp);
  const signed = direction === "debit" ? -amountCents : amountCents;

  const result = await adminAdjustWallet({ sellerId, amountCents: signed, note, adminId: owner.id });
  if (!result.ok) return { ok: false, error: result.error };
  await audit(owner.id, "wallet.manual_adjustment", "seller", sellerId, { amountCents: signed, note });
  revalidatePath("/owner/marketplace/sellers");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Platform / seller coupons (owner can issue both scopes)
// ---------------------------------------------------------------------------

export async function saveOwnerCouponAction(
  _prev: OwnerMarketActionResult | null,
  formData: FormData,
): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }

  const code = String(formData.get("code") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) return { ok: false, error: "كود الكوبون غير صالح (3-24 حرف/رقم)" };

  const scope = String(formData.get("scope") ?? "platform") === "seller" ? "seller" : "platform";
  const sellerIdRaw = String(formData.get("sellerId") ?? "");
  let sellerId: string | null = null;
  if (scope === "seller") {
    const [seller] = await db.select({ id: sellers.id }).from(sellers).where(eq(sellers.id, sellerIdRaw)).limit(1);
    if (!seller) return { ok: false, error: "اختر بائعاً صحيحاً للكوبون الخاص بمتجره" };
    sellerId = seller.id;
  }

  const discountType = String(formData.get("discountType") ?? "percent") === "fixed" ? "fixed" : "percent";
  const discountValue = discountType === "percent" ? Math.round(Number(formData.get("value")) || 0) : parseEgpToCents(formData.get("value"));
  if (discountType === "percent" && (discountValue < 1 || discountValue > 90)) return { ok: false, error: "النسبة بين 1 و 90%" };
  if (discountType === "fixed" && discountValue <= 0) return { ok: false, error: "قيمة الخصم غير صالحة" };

  const minPurchaseCents = parseEgpToCents(formData.get("minPurchaseEgp"));
  const maxDiscountCents = discountType === "percent" ? parseEgpToCents(formData.get("maxDiscountEgp")) : 0;
  const expiresRaw = String(formData.get("expiresAt") ?? "");
  const expiresAt = expiresRaw ? new Date(expiresRaw) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) return { ok: false, error: "تاريخ الصلاحية غير صالح" };
  const startsRaw = String(formData.get("startsAt") ?? "");
  const startsAt = startsRaw ? new Date(startsRaw) : null;
  const usageLimitRaw = String(formData.get("usageLimit") ?? "").trim();
  const usageLimit = usageLimitRaw ? Math.max(1, Math.min(1_000_000, parseInt(usageLimitRaw, 10) || 0)) : null;
  const description = String(formData.get("description") ?? "").trim().slice(0, 300);

  const [duplicate] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (duplicate) return { ok: false, error: "الكود مستخدم بالفعل" };

  await db.insert(coupons).values({
    code,
    scope,
    sellerId,
    discountType,
    discountValue,
    minPurchaseCents,
    maxDiscountCents,
    startsAt,
    expiresAt,
    usageLimit,
    perUserLimit: 1,
    status: "active",
    description,
    createdBy: owner.id,
  });
  await audit(owner.id, "coupon.created", "coupon", code, { scope, sellerId, discountType, discountValue });
  revalidatePath("/owner/marketplace/coupons");
  return { ok: true };
}

export async function setOwnerCouponStatusAction(couponId: string, status: "active" | "disabled"): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  await db.update(coupons).set({ status, updatedAt: new Date() }).where(eq(coupons.id, couponId));
  await audit(owner.id, "coupon.status", "coupon", couponId, { status });
  revalidatePath("/owner/marketplace/coupons");
  return { ok: true };
}

export async function deleteOwnerCouponAction(couponId: string): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  await db.delete(coupons).where(eq(coupons.id, couponId));
  revalidatePath("/owner/marketplace/coupons");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Platform settings (default commission etc.)
// ---------------------------------------------------------------------------

export async function saveMarketplaceSettingsAction(
  _prev: OwnerMarketActionResult | null,
  formData: FormData,
): Promise<OwnerMarketActionResult> {
  let owner;
  try {
    owner = await requireOwnerUser();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }

  const commissionPercent = Math.min(90, Math.max(0, Number(formData.get("commissionPercent")) || 15));
  const minWithdrawalEgp = Math.min(1_000_000, Math.max(1, Number(formData.get("minWithdrawalEgp")) || 100));
  const paymentInstructions = String(formData.get("paymentInstructions") ?? "").trim().slice(0, 2000);
  const supportWhatsapp = String(formData.get("supportWhatsapp") ?? "").trim().slice(0, 40);
  const requireProductApproval = formData.get("requireProductApproval") === "true";
  const requireSellerApproval = formData.get("requireSellerApproval") === "true";

  const value = {
    commissionPercent,
    minWithdrawalEgp,
    paymentInstructions,
    supportWhatsapp,
    requireProductApproval,
    requireSellerApproval,
    currency: "EGP",
  };

  await db
    .insert(platformSettings)
    .values({ key: "marketplace_settings", value: value as never, updatedBy: owner.id, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: value as never, updatedBy: owner.id, updatedAt: new Date() },
    });
  await audit(owner.id, "marketplace.settings_updated", "platform_settings", "marketplace_settings", { commissionPercent });
  revalidatePath("/owner/marketplace");
  revalidatePath("/sell");
  return { ok: true };
}
