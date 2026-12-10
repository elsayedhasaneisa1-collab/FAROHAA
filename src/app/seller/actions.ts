"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  coupons,
  productCategories,
  productReviews,
  products,
  sellerApplications,
  sellers,
  stores,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getMarketplaceSettings, requireSellerContext } from "@/lib/marketplace/access";
import {
  deliverOrderItem,
  requestWithdrawal,
} from "@/lib/marketplace/service";
import { makeSlug, parseEgpToCents } from "@/lib/marketplace/format";

export type SellerActionResult = { ok: true; id?: string } | { ok: false; error: string };

function safeUrl(value: FormDataEntryValue | null): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (text.startsWith("/") && !text.startsWith("//")) return text.slice(0, 600);
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href.slice(0, 600) : "";
  } catch {
    return "";
  }
}

function parseStringArray(raw: FormDataEntryValue | null): string[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed.map((v) => String(v)).filter((v) => v.length > 0 && v.length <= 800).slice(0, 12);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Seller application
// ---------------------------------------------------------------------------

export async function applySellerAction(
  _prev: SellerActionResult | null,
  formData: FormData,
): Promise<SellerActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "سجّل دخول الأول" };

  const storeName = String(formData.get("storeName") ?? "").trim().slice(0, 80);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 30);
  const description = String(formData.get("description") ?? "").trim().slice(0, 1200);
  const logoUrl = safeUrl(formData.get("logoUrl"));
  const categoryId = String(formData.get("categoryId") ?? "");

  if (storeName.length < 3) return { ok: false, error: "اسم المتجر لازم يكون 3 أحرف على الأقل" };
  if (phone.replace(/\D/g, "").length < 8) return { ok: false, error: "اكتب رقم تواصل صحيح" };

  const [existingSeller] = await db.select({ id: sellers.id }).from(sellers).where(eq(sellers.userId, user.id)).limit(1);
  if (existingSeller) return { ok: false, error: "لديك حساب بائع بالفعل" };

  const [pendingApp] = await db
    .select({ id: sellerApplications.id, status: sellerApplications.status })
    .from(sellerApplications)
    .where(and(eq(sellerApplications.userId, user.id), eq(sellerApplications.status, "pending")))
    .limit(1);
  if (pendingApp) return { ok: false, error: "طلب انضمامك قيد المراجعة بالفعل" };

  let safeCategory: string | null = null;
  if (categoryId) {
    const [cat] = await db.select({ id: productCategories.id }).from(productCategories).where(eq(productCategories.id, categoryId)).limit(1);
    safeCategory = cat?.id ?? null;
  }

  const [app] = await db
    .insert(sellerApplications)
    .values({
      userId: user.id,
      storeName,
      storeSlug: makeSlug(storeName, "store"),
      storeDescription: description,
      logoUrl,
      phone,
      categoryId: safeCategory,
      status: "pending",
    })
    .returning({ id: sellerApplications.id });

  revalidatePath("/sell");
  return { ok: true, id: app?.id };
}

// ---------------------------------------------------------------------------
// Store profile
// ---------------------------------------------------------------------------

export async function updateStoreAction(
  _prev: SellerActionResult | null,
  formData: FormData,
): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "منطقة البائع محمية — سجّل دخول بحساب بائع معتمد" };
  }

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const tagline = String(formData.get("tagline") ?? "").trim().slice(0, 160);
  const description = String(formData.get("description") ?? "").trim().slice(0, 2000);
  const logoUrl = safeUrl(formData.get("logoUrl"));
  const coverUrl = safeUrl(formData.get("coverUrl"));
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 30);
  const payoutMethod = String(formData.get("payoutMethod") ?? "instapay").slice(0, 30);
  const payoutDetails = String(formData.get("payoutDetails") ?? "").trim().slice(0, 200);
  const accountName = String(formData.get("accountName") ?? "").trim().slice(0, 120);

  if (name.length < 2) return { ok: false, error: "اسم المتجر قصير جداً" };

  await db
    .update(stores)
    .set({ name, tagline, description, logoUrl, coverUrl, updatedAt: new Date() })
    .where(eq(stores.id, ctx.store.id));
  await db
    .update(sellers)
    .set({ phone, payoutMethod, payoutDetails, payoutAccountName: accountName, displayName: name, updatedAt: new Date() })
    .where(eq(sellers.id, ctx.seller.id));

  revalidatePath("/seller/store");
  revalidatePath(`/stores/${ctx.store.slug}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function saveProductAction(
  _prev: SellerActionResult | null,
  formData: FormData,
): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح لك بإدارة المنتجات" };
  }

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const subtitle = String(formData.get("subtitle") ?? "").trim().slice(0, 180);
  const description = String(formData.get("description") ?? "").trim().slice(0, 6000);
  const features = String(formData.get("features") ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 14);
  const categoryId = String(formData.get("categoryId") ?? "");
  const priceCents = parseEgpToCents(formData.get("priceEgp"));
  const discountInput = parseEgpToCents(formData.get("discountEgp"));
  const saleEndsRaw = String(formData.get("saleEndsAt") ?? "");
  const saleEndsAt = saleEndsRaw ? new Date(saleEndsRaw) : null;
  const images = parseStringArray(formData.get("images"));
  const previewVideoUrl = safeUrl(formData.get("previewVideoUrl"));
  const previewTemplateId = String(formData.get("previewTemplateId") ?? "").trim().slice(0, 60) || null;
  const designs = parseStringArray(formData.get("designs"))
    .map((url, i) => ({ id: `d-${i}-${Math.random().toString(36).slice(2, 7)}`, name: `تصميم ${i + 1}`, url }));
  const intent = String(formData.get("intent") ?? "submit");

  if (title.length < 3) return { ok: false, error: "اسم الهدية/المنتج لازم يكون 3 أحرف على الأقل" };
  if (priceCents <= 0) return { ok: false, error: "حدد سعراً صحيحاً أكبر من صفر" };
  const discountPriceCents = discountInput > 0 && discountInput < priceCents ? discountInput : 0;
  if (saleEndsAt && Number.isNaN(saleEndsAt.getTime())) return { ok: false, error: "تاريخ نهاية العرض غير صالح" };

  let safeCategory: string | null = null;
  if (categoryId) {
    const [cat] = await db.select({ id: productCategories.id }).from(productCategories).where(eq(productCategories.id, categoryId)).limit(1);
    safeCategory = cat?.id ?? null;
  }

  const settings = await getMarketplaceSettings();

  // Update path — ownership is enforced in the WHERE clause.
  if (id) {
    const [existing] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.sellerId, ctx.seller.id)))
      .limit(1);
    if (!existing) return { ok: false, error: "المنتج غير موجود أو لا يخص متجرك" };

    let nextStatus = existing.status;
    let publishedAt = existing.publishedAt;
    if (intent === "submit") {
      nextStatus = settings.requireProductApproval ? "pending" : "approved";
      if (nextStatus === "approved" && !publishedAt) publishedAt = new Date();
    } else if (intent === "draft" && existing.status !== "approved") {
      nextStatus = "draft";
    }

    await db
      .update(products)
      .set({
        categoryId: safeCategory,
        title,
        subtitle,
        description,
        features,
        priceCents,
        discountPriceCents,
        saleEndsAt: discountPriceCents > 0 ? saleEndsAt : null,
        images,
        coverUrl: images[0] ?? existing.coverUrl,
        previewVideoUrl,
        previewTemplateId,
        customizableDesigns: designs,
        status: nextStatus,
        publishedAt,
        rejectionReason: nextStatus === "pending" ? "" : existing.rejectionReason,
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, id), eq(products.sellerId, ctx.seller.id)));

    revalidatePath("/seller/products");
    revalidatePath(`/marketplace/product/${existing.slug}`);
    return { ok: true, id };
  }

  // Create path.
  const status = intent === "draft" ? "draft" : settings.requireProductApproval ? "pending" : "approved";
  const slug = makeSlug(title, "gift");
  try {
    const [created] = await db
      .insert(products)
      .values({
        sellerId: ctx.seller.id,
        storeId: ctx.store.id,
        categoryId: safeCategory,
        title,
        slug,
        subtitle,
        description,
        features,
        priceCents,
        discountPriceCents,
        saleEndsAt: discountPriceCents > 0 ? saleEndsAt : null,
        images,
        coverUrl: images[0] ?? "",
        previewVideoUrl,
        previewTemplateId,
        customizableDesigns: designs,
        status,
        isActive: true,
        publishedAt: status === "approved" ? new Date() : null,
      })
      .returning({ id: products.id, slug: products.slug });

    revalidatePath("/seller/products");
    revalidatePath("/marketplace");
    return { ok: true, id: created?.id };
  } catch {
    return { ok: false, error: "تعذر حفظ المنتج (تعارض في الرابط) — حاول مرة أخرى" };
  }
}

export async function setProductActiveAction(productId: string, active: boolean): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const [product] = await db
    .select({ id: products.id, slug: products.slug, status: products.status })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.sellerId, ctx.seller.id)))
    .limit(1);
  if (!product) return { ok: false, error: "المنتج غير موجود" };
  if (product.status !== "approved") return { ok: false, error: "لا يمكن تفعيل منتج غير معتمد بعد" };

  await db.update(products).set({ isActive: active, updatedAt: new Date() }).where(eq(products.id, product.id));
  revalidatePath("/seller/products");
  revalidatePath("/marketplace");
  revalidatePath(`/marketplace/product/${product.slug}`);
  return { ok: true };
}

export async function deleteProductAction(productId: string): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const [product] = await db
    .select({ id: products.id, storeId: products.storeId })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.sellerId, ctx.seller.id)))
    .limit(1);
  if (!product) return { ok: false, error: "المنتج غير موجود" };

  await db.delete(products).where(eq(products.id, product.id));
  const countRows = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.storeId, product.storeId), eq(products.status, "approved"), eq(products.isActive, true)));
  await db.update(stores).set({ productsCount: countRows.length, updatedAt: new Date() }).where(eq(stores.id, product.storeId));

  revalidatePath("/seller/products");
  revalidatePath("/marketplace");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Order fulfillment + wallet
// ---------------------------------------------------------------------------

export async function deliverItemAction(
  orderItemId: string,
  deliveryNote: string,
  giftToken = "",
): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const result = await deliverOrderItem({
    orderItemId,
    sellerId: ctx.seller.id,
    deliveryNote,
    giftToken,
  });
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/seller/orders");
  revalidatePath("/seller/wallet");
  return { ok: true };
}

export async function requestWithdrawalAction(
  _prev: SellerActionResult | null,
  formData: FormData,
): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const amountCents = parseEgpToCents(formData.get("amountEgp"));
  const method = String(formData.get("method") ?? "instapay").slice(0, 30);
  const accountDetails = String(formData.get("accountDetails") ?? "").trim();
  const accountName = String(formData.get("accountName") ?? "").trim();

  const result = await requestWithdrawal({
    sellerId: ctx.seller.id,
    amountCents,
    method,
    accountDetails,
    accountName,
  });
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/seller/wallet");
  return { ok: true, id: result.id };
}

// ---------------------------------------------------------------------------
// Seller coupons
// ---------------------------------------------------------------------------

export async function saveSellerCouponAction(
  _prev: SellerActionResult | null,
  formData: FormData,
): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }

  const code = String(formData.get("code") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) return { ok: false, error: "كود الكوبون غير صالح (3-24 حرف/رقم بدون مسافات)" };
  const discountType = String(formData.get("discountType") ?? "percent") === "fixed" ? "fixed" : "percent";
  const rawValue = parseEgpToCents(formData.get("value"));
  const discountValue = discountType === "percent" ? Math.round(Number(formData.get("value")) || 0) : rawValue;
  if (discountType === "percent" && (discountValue < 1 || discountValue > 90)) return { ok: false, error: "النسبة لازم تكون بين 1 و 90%" };
  if (discountType === "fixed" && discountValue <= 0) return { ok: false, error: "قيمة الخصم غير صالحة" };

  const minPurchaseCents = parseEgpToCents(formData.get("minPurchaseEgp"));
  const maxDiscountCents = discountType === "percent" ? parseEgpToCents(formData.get("maxDiscountEgp")) : 0;
  const expiresRaw = String(formData.get("expiresAt") ?? "");
  const expiresAt = expiresRaw ? new Date(expiresRaw) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) return { ok: false, error: "تاريخ الصلاحية غير صالح" };
  const usageLimitRaw = String(formData.get("usageLimit") ?? "").trim();
  const usageLimit = usageLimitRaw ? Math.max(1, Math.min(100000, parseInt(usageLimitRaw, 10) || 0)) : null;

  const [duplicate] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (duplicate) return { ok: false, error: "الكود مستخدم بالفعل — اختر كوداً آخر" };

  await db.insert(coupons).values({
    code,
    scope: "seller",
    sellerId: ctx.seller.id,
    discountType,
    discountValue,
    minPurchaseCents,
    maxDiscountCents,
    expiresAt,
    usageLimit,
    perUserLimit: 1,
    status: "active",
    description: `كوبون متجر ${ctx.store.name}`,
  });

  revalidatePath("/seller/coupons");
  return { ok: true };
}

export async function toggleSellerCouponAction(couponId: string, active: boolean): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  await db
    .update(coupons)
    .set({ status: active ? "active" : "disabled", updatedAt: new Date() })
    .where(and(eq(coupons.id, couponId), eq(coupons.sellerId, ctx.seller.id)));
  revalidatePath("/seller/coupons");
  return { ok: true };
}

export async function deleteSellerCouponAction(couponId: string): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  await db.delete(coupons).where(and(eq(coupons.id, couponId), eq(coupons.sellerId, ctx.seller.id)));
  revalidatePath("/seller/coupons");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Review replies
// ---------------------------------------------------------------------------

export async function replyReviewAction(reviewId: string, reply: string): Promise<SellerActionResult> {
  let ctx;
  try {
    ctx = await requireSellerContext();
  } catch {
    return { ok: false, error: "غير مصرح" };
  }
  const text = reply.trim().slice(0, 800);
  if (text.length < 2) return { ok: false, error: "اكتب رداً مختصراً" };

  const [review] = await db
    .select({ id: productReviews.id })
    .from(productReviews)
    .where(and(eq(productReviews.id, reviewId), eq(productReviews.sellerId, ctx.seller.id)))
    .limit(1);
  if (!review) return { ok: false, error: "التقييم غير موجود" };

  await db
    .update(productReviews)
    .set({ sellerReply: text, sellerRepliedAt: new Date(), updatedAt: new Date() })
    .where(eq(productReviews.id, review.id));
  revalidatePath("/seller/reviews");
  return { ok: true };
}
