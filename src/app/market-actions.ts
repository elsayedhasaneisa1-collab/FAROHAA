"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  couponUsages,
  giftLinks,
  gifts,
  orderItems,
  orders,
  productReviews,
  products,
  sellerApplications,
  sellers,
  stores,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { confirmOrderPayment } from "@/lib/finance";
import {
  computeSplit,
  effectivePriceCents,
  evaluateCoupon,
  formatMoney,
  getMarketSettings,
  normalizeCouponCode,
  refreshRatings,
  slugify,
  UUID_RE,
} from "@/lib/marketplace";
import { safeDashboardDestination } from "@/lib/safe-navigation";
import { uploadAndRecordImage } from "@/lib/storage";
import { defaultConfig, isTemplateId } from "@/lib/templates";

function str(fd: FormData, key: string, max = 2000): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

function withMsg(path: string, kind: "ok" | "err", msg: string): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}${kind}=${encodeURIComponent(msg)}`;
}

// ---------------------------------------------------------------------------
// Seller application
// ---------------------------------------------------------------------------
export async function applySellerAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/sell");
  const storeName = str(fd, "storeName", 60);
  const storeSlug = slugify(str(fd, "storeSlug", 60) || storeName);
  const phone = str(fd, "phone", 30);
  const description = str(fd, "description", 1000);
  const portfolioUrl = str(fd, "portfolioUrl", 300);

  let error = "";
  if (storeName.length < 2) error = "اكتب اسم المتجر (حرفين على الأقل).";
  else if (!/^[a-z0-9-]{3,40}$/.test(storeSlug)) error = "رابط المتجر لازم يكون بالإنجليزي (حروف صغيرة وأرقام و -) من 3 إلى 40 حرف.";
  else if (description.length < 20) error = "اكتب وصفاً لنشاطك لا يقل عن 20 حرفاً.";
  else if (!/^[+0-9\s-]{8,20}$/.test(phone)) error = "اكتب رقم هاتف صحيح للتواصل.";
  else if (portfolioUrl && !/^https?:\/\//i.test(portfolioUrl)) error = "رابط الأعمال لازم يبدأ بـ http أو https.";

  if (!error) {
    const [existingSeller] = await db.select({ id: sellers.id }).from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    const [pending] = await db
      .select({ id: sellerApplications.id })
      .from(sellerApplications)
      .where(and(eq(sellerApplications.userId, user.id), eq(sellerApplications.status, "pending")))
      .limit(1);
    const [slugStore] = await db.select({ id: stores.id }).from(stores).where(eq(stores.slug, storeSlug)).limit(1);
    const [slugApp] = await db
      .select({ id: sellerApplications.id })
      .from(sellerApplications)
      .where(and(eq(sellerApplications.storeSlug, storeSlug), eq(sellerApplications.status, "pending")))
      .limit(1);
    if (existingSeller) error = "حسابك بائع بالفعل.";
    else if (pending) error = "لديك طلب انضمام قيد المراجعة بالفعل.";
    else if (slugStore || slugApp) error = "رابط المتجر محجوز، اختر رابطاً آخر.";
  }
  if (error) redirect(withMsg("/sell", "err", error));

  await db.insert(sellerApplications).values({ userId: user.id, storeName, storeSlug, phone, description, portfolioUrl });
  revalidatePath("/owner/market");
  redirect(withMsg("/sell", "ok", "تم إرسال طلبك! ستتم مراجعته من الإدارة قبل تفعيل متجرك."));
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------
async function loadPurchasable(productId: string) {
  if (!UUID_RE.test(productId)) return null;
  const [row] = await db
    .select({ product: products, store: stores, seller: sellers })
    .from(products)
    .innerJoin(stores, eq(stores.id, products.storeId))
    .innerJoin(sellers, eq(sellers.id, products.sellerId))
    .where(eq(products.id, productId))
    .limit(1);
  if (!row) return null;
  if (row.product.status !== "approved" || !row.product.isActive || row.product.deletedAt) return null;
  if (row.store.status !== "active" || row.seller.status !== "active") return null;
  return row;
}

export type CouponPreview =
  | { ok: true; code: string; discountCents: number; finalCents: number; discountLabel: string; finalLabel: string }
  | { ok: false; error: string };

/** Used by the product page to show the discount + final price BEFORE checkout. */
export async function previewCouponAction(productId: string, code: string): Promise<CouponPreview> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول لتجربة الكوبون." };
  const row = await loadPurchasable(productId);
  if (!row) return { ok: false, error: "المنتج غير متاح حالياً." };
  const amount = effectivePriceCents(row.product);
  const check = await evaluateCoupon({ code, userId: user.id, productId: row.product.id, sellerId: row.seller.id, amountCents: amount });
  if (!check.ok) return check;
  return {
    ok: true,
    code: check.coupon.code,
    discountCents: check.discountCents,
    finalCents: check.finalCents,
    discountLabel: formatMoney(check.discountCents),
    finalLabel: formatMoney(check.finalCents),
  };
}

function newOrderNumber(): string {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `FD-${ymd}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function createOrderAction(fd: FormData): Promise<void> {
  const productId = str(fd, "productId", 40);
  const rawBack = str(fd, "back", 200);
  const backTo = rawBack ? safeDashboardDestination(rawBack) : "/marketplace";
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(backTo)}`);

  const row = await loadPurchasable(productId);
  if (!row) redirect(withMsg(backTo, "err", "المنتج غير متاح للشراء حالياً."));
  if (row.seller.userId === user.id) redirect(withMsg(backTo, "err", "لا يمكنك شراء منتج من متجرك."));

  const settings = await getMarketSettings();
  const unit = effectivePriceCents(row.product);
  const code = normalizeCouponCode(fd.get("coupon"));
  let discount = 0;
  let couponId: string | null = null;
  let couponScope: "platform" | "seller" | null = null;
  if (code) {
    const check = await evaluateCoupon({ code, userId: user.id, productId: row.product.id, sellerId: row.seller.id, amountCents: unit });
    if (!check.ok) redirect(withMsg(backTo, "err", check.error));
    discount = check.discountCents;
    couponId = check.coupon.id;
    couponScope = check.coupon.scope;
  }
  const rateBps = row.seller.commissionRateBps ?? settings.defaultCommissionBps;
  const split = computeSplit({ unitCents: unit, discountCents: discount, couponScope, rateBps });
  const orderNumber = newOrderNumber();

  const order = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(orders)
      .values({
        orderNumber,
        userId: user.id,
        buyerId: user.id,
        productId: row.product.id,
        pricePaid: (split.paid / 100).toFixed(2),
        status: "pending",
        subtotalCents: split.unit,
        discountCents: split.discount,
        totalCents: split.paid,
        currency: row.product.currency,
        paymentProvider: "manual",
        couponId,
        couponCode: couponId ? code : "",
        buyerNote: str(fd, "note", 500),
        metadata: { source: "marketplace" },
      })
      .returning();
    await tx.insert(orderItems).values({
      orderId: created.id,
      itemType: "marketplace_product",
      productId: row.product.id,
      sellerId: row.seller.id,
      storeId: row.store.id,
      title: row.product.title,
      quantity: 1,
      unitPriceCents: split.unit,
      totalCents: split.unit,
      discountCents: split.discount,
      paidCents: split.paid,
      commissionRateBps: split.rateBps,
      platformFeeCents: split.platformFeeCents,
      sellerNetCents: split.sellerNetCents,
    });
    if (couponId) {
      await tx.insert(couponUsages).values({ couponId, userId: user.id, orderId: created.id, discountCents: split.discount });
    }
    return created;
  });

  // Free after discount → nothing to verify, confirm immediately (still records commissions = 0).
  if (order.totalCents === 0) await confirmOrderPayment(order.id, null, "طلب مجاني بعد الخصم");
  revalidatePath("/dashboard/purchases");
  redirect(withMsg(`/orders/${orderNumber}`, "ok", order.totalCents === 0 ? "تم تأكيد طلبك المجاني، خصّص هديتك الآن." : "تم إنشاء الطلب. أكمل الدفع ثم أرسل رقم العملية."));
}

async function loadOwnOrder(orderNumber: string, userId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.orderNumber, orderNumber.slice(0, 40)), eq(orders.userId, userId)))
    .limit(1);
  return order ?? null;
}

/** Buyer submits payment reference/receipt. This is NOT a payment confirmation. */
export async function submitPaymentAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const orderNumber = str(fd, "orderNumber", 40);
  const path = `/orders/${orderNumber}`;
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  const order = await loadOwnOrder(orderNumber, user.id);
  if (!order) redirect("/dashboard/purchases");
  if (order.status !== "pending" && order.status !== "under_review") redirect(withMsg(path, "err", "لا يمكن تعديل بيانات الدفع لهذا الطلب."));

  const method = str(fd, "method", 40);
  const reference = str(fd, "reference", 120);
  if (!method || reference.length < 4) redirect(withMsg(path, "err", "اختر وسيلة الدفع واكتب رقم العملية (4 أحرف على الأقل)."));

  let proofUrl = order.paymentProofUrl;
  const file = fd.get("receipt");
  if (file instanceof File && file.size > 0) {
    try {
      const uploaded = await uploadAndRecordImage({ userId: user.id, file, purpose: "payment_proof" });
      proofUrl = uploaded.url;
    } catch (e) {
      redirect(withMsg(path, "err", e instanceof Error ? e.message : "تعذر رفع الإيصال."));
    }
  }
  await db
    .update(orders)
    .set({ status: "under_review", paymentProvider: method, paymentReference: reference, paymentProofUrl: proofUrl, paymentSubmittedAt: new Date(), updatedAt: new Date() })
    .where(eq(orders.id, order.id));
  revalidatePath("/owner/market");
  redirect(withMsg(path, "ok", "تم إرسال بيانات الدفع. سيتم تأكيد الطلب بعد تحقق الإدارة من استلام المبلغ."));
}

export async function cancelOrderAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const orderNumber = str(fd, "orderNumber", 40);
  if (!user) redirect("/login");
  const order = await loadOwnOrder(orderNumber, user.id);
  if (!order) redirect("/dashboard/purchases");
  if (order.status !== "pending") redirect(withMsg(`/orders/${orderNumber}`, "err", "يمكن إلغاء الطلبات غير المدفوعة فقط."));
  await db.update(orders).set({ status: "cancelled", updatedAt: new Date() }).where(eq(orders.id, order.id));
  redirect(withMsg(`/orders/${orderNumber}`, "ok", "تم إلغاء الطلب."));
}

// ---------------------------------------------------------------------------
// Delivery: buyer customizes the purchased gift → real interactive gift link.
// ---------------------------------------------------------------------------
async function loadOwnPaidItem(orderItemId: string, userId: string) {
  if (!UUID_RE.test(orderItemId)) return null;
  const [row] = await db
    .select({ item: orderItems, order: orders, product: products })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .leftJoin(products, eq(products.id, orderItems.productId))
    .where(and(eq(orderItems.id, orderItemId), eq(orders.userId, userId), inArray(orders.status, ["paid", "completed"])))
    .limit(1);
  return row ?? null;
}

export async function customizeGiftAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const orderNumber = str(fd, "orderNumber", 40);
  const path = `/orders/${orderNumber}`;
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  const row = await loadOwnPaidItem(str(fd, "orderItemId", 40), user.id);
  if (!row || !row.product) redirect(withMsg(path, "err", "لا يمكن تخصيص هذا العنصر قبل تأكيد الدفع."));

  const recipientName = str(fd, "recipientName", 60);
  const senderName = str(fd, "senderName", 60);
  const message = str(fd, "message", 600);
  const headline = str(fd, "headline", 120);
  if (recipientName.length < 2 || senderName.length < 2) redirect(withMsg(path, "err", "اكتب اسم المرسل والمستلم."));
  if (message.length < 10) redirect(withMsg(path, "err", "الرسالة لازم تكون 10 حروف على الأقل."));

  const product = row.product;
  const template = isTemplateId(product.baseTemplate) ? row.product.baseTemplate : "royal";
  const images = product.images.slice(0, 8);
  const config = {
    ...defaultConfig(template),
    ...(headline ? { headline } : {}),
    ...(images[0]
      ? {
          photoUrl: images[0],
          photos: images.map((url, i) => ({ id: `p${i}`, url })),
          gallery: images.map((url, i) => ({ id: `g${i}`, url })),
        }
      : {}),
    signature: senderName,
  };
  const customization = { recipientName, senderName, message, headline };
  const now = new Date();

  const token = await db.transaction(async (tx) => {
    if (row.item.giftId) {
      const [updated] = await tx
        .update(gifts)
        .set({ recipientName, senderName, message, config, updatedAt: now })
        .where(and(eq(gifts.id, row.item.giftId), eq(gifts.userId, user.id)))
        .returning({ token: gifts.token });
      await tx.update(orderItems).set({ customization }).where(eq(orderItems.id, row.item.id));
      if (updated) return updated.token;
    }
    const newToken = randomBytes(24).toString("base64url");
    const [gift] = await tx
      .insert(gifts)
      .values({
        userId: user.id,
        token: newToken,
        template,
        config,
        recipientName,
        senderName,
        occasion: product.occasion,
        message,
        effect: "confetti",
        status: "published",
        publishedAt: now,
      })
      .returning({ id: gifts.id, token: gifts.token });
    await tx.insert(giftLinks).values({ giftId: gift.id, userId: user.id, token: gift.token }).onConflictDoNothing({ target: giftLinks.token });
    await tx.update(orderItems).set({ giftId: gift.id, customization, fulfillmentStatus: "delivered" }).where(eq(orderItems.id, row.item.id));
    const [{ open }] = await tx
      .select({ open: sql<number>`count(*)::int` })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, row.order.id), eq(orderItems.fulfillmentStatus, "pending")));
    if (open === 0) await tx.update(orders).set({ status: "completed", updatedAt: now }).where(eq(orders.id, row.order.id));
    return gift.token;
  });
  revalidatePath(path);
  revalidatePath("/dashboard/gifts");
  redirect(withMsg(path, "ok", `هديتك جاهزة! رابطها: /g/${token}`));
}

// ---------------------------------------------------------------------------
// Verified-purchase reviews
// ---------------------------------------------------------------------------
export async function submitReviewAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  const orderNumber = str(fd, "orderNumber", 40);
  const path = `/orders/${orderNumber}`;
  if (!user) redirect("/login");
  const row = await loadOwnPaidItem(str(fd, "orderItemId", 40), user.id);
  if (!row || !row.product || !row.item.sellerId || !row.item.storeId) redirect(withMsg(path, "err", "التقييم متاح بعد الشراء فقط."));
  const rating = Number(fd.get("rating"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) redirect(withMsg(path, "err", "اختر تقييماً من 1 إلى 5."));
  const inserted = await db
    .insert(productReviews)
    .values({
      productId: row.product.id,
      storeId: row.item.storeId,
      sellerId: row.item.sellerId,
      userId: user.id,
      orderItemId: row.item.id,
      rating,
      comment: str(fd, "comment", 1000),
    })
    .onConflictDoNothing()
    .returning({ id: productReviews.id });
  if (!inserted[0]) redirect(withMsg(path, "err", "قيّمت هذا المنتج بالفعل."));
  const reviewed = row.product;
  if (reviewed) {
    await refreshRatings(reviewed.id, row.item.storeId);
    revalidatePath(`/marketplace/${reviewed.slug}`);
  }
  redirect(withMsg(path, "ok", "شكراً لتقييمك!"));
}
