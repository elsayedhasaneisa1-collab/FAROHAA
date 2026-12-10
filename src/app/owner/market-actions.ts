"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  appConfig,
  auditLogs,
  coupons,
  orders,
  platformSettings,
  productCategories,
  productReviews,
  products,
  sellerApplications,
  sellers,
  sellerWallets,
  shops,
  stores,
  userRoles,
  users,
} from "@/db/schema";
import { confirmOrderPayment, FinanceError, manualAdjustment, refundOrder, releaseMaturedEarnings, reviewWithdrawal } from "@/lib/finance";
import { normalizeCouponCode, parseMoneyToCents, refreshRatings, slugify, UUID_RE } from "@/lib/marketplace";
import { requireOwnerUser } from "@/lib/owner";

function str(fd: FormData, key: string, max = 2000): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}
function go(tab: string, kind: "ok" | "err", msg: string): never {
  redirect(`/owner/market?tab=${tab}&${kind}=${encodeURIComponent(msg)}`);
}
async function owner() {
  try {
    return await requireOwnerUser();
  } catch {
    redirect("/owner");
  }
}
async function audit(actorId: string, action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}) {
  await db.insert(auditLogs).values({ actorId, action, entityType, entityId, metadata });
}
function parsePercentToBps(raw: string): number | null {
  if (!raw) return null;
  const n = Number(raw.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) return NaN;
  return Math.round(n * 100);
}
function parseDate(raw: string): Date | null | "invalid" {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}
function done(tab: string, msg: string): never {
  revalidatePath("/owner/market");
  revalidatePath("/marketplace");
  go(tab, "ok", msg);
}

// ---------------------------------------------------------------------------
// Seller applications & sellers
// ---------------------------------------------------------------------------
export async function reviewApplicationAction(fd: FormData) {
  const actor = await owner();
  const id = str(fd, "id", 40);
  const decision = str(fd, "decision");
  const note = str(fd, "note", 500);
  if (!UUID_RE.test(id)) go("sellers", "err", "طلب غير صالح");
  const bps = parsePercentToBps(str(fd, "commission", 10));
  if (Number.isNaN(bps)) go("sellers", "err", "نسبة العمولة غير صالحة");

  let error = "";
  try {
    await db.transaction(async (tx) => {
      const [app] = await tx.select().from(sellerApplications).where(eq(sellerApplications.id, id)).for("update");
      if (!app || app.status !== "pending") throw new FinanceError("الطلب غير موجود أو تمت مراجعته");
      const now = new Date();
      if (decision === "reject") {
        await tx.update(sellerApplications).set({ status: "rejected", reviewNote: note, reviewedBy: actor.id, reviewedAt: now }).where(eq(sellerApplications.id, id));
        return;
      }
      const [already] = await tx.select({ id: sellers.id }).from(sellers).where(eq(sellers.userId, app.userId)).limit(1);
      if (already) throw new FinanceError("المستخدم بائع بالفعل");
      const [slugTaken] = await tx.select({ id: stores.id }).from(stores).where(eq(stores.slug, app.storeSlug)).limit(1);
      if (slugTaken) throw new FinanceError("رابط المتجر مستخدم، ارفض الطلب واطلب رابطاً آخر");
      const [seller] = await tx
        .insert(sellers)
        .values({ userId: app.userId, applicationId: app.id, commissionRateBps: bps, approvedAt: now })
        .returning();
      const [store] = await tx
        .insert(stores)
        .values({ sellerId: seller.id, slug: app.storeSlug, name: app.storeName, description: app.description })
        .returning({ id: stores.id });
      await tx
        .insert(shops)
        .values({ id: store.id, ownerId: app.userId, name: app.storeName, slug: app.storeSlug, status: "approved", approvedAt: now })
        .onConflictDoNothing();
      await tx.insert(sellerWallets).values({ sellerId: seller.id }).onConflictDoNothing();
      const [u] = await tx.select({ role: users.role }).from(users).where(eq(users.id, app.userId)).limit(1);
      if (u?.role === "user") await tx.update(users).set({ role: "merchant", updatedAt: now }).where(eq(users.id, app.userId));
      const [existingRole] = await tx.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, app.userId)).limit(1);
      if (!existingRole) {
        await tx.insert(userRoles).values({ userId: app.userId, role: "seller", updatedAt: now }).onConflictDoNothing();
      } else if (existingRole.role !== "admin") {
        await tx.update(userRoles).set({ role: "seller", updatedAt: now }).where(eq(userRoles.userId, app.userId));
      }
      await tx.update(sellerApplications).set({ status: "approved", reviewNote: note, reviewedBy: actor.id, reviewedAt: now }).where(eq(sellerApplications.id, id));
    });
  } catch (e) {
    error = e instanceof FinanceError ? e.message : "تعذر تنفيذ العملية";
  }
  if (error) go("sellers", "err", error);
  await audit(actor.id, `seller_application.${decision === "reject" ? "reject" : "approve"}`, "seller_application", id);
  done("sellers", decision === "reject" ? "تم رفض الطلب" : "تمت الموافقة وتفعيل المتجر");
}

export async function setSellerStatusAction(fd: FormData) {
  const actor = await owner();
  const sellerId = str(fd, "sellerId", 40);
  const status = str(fd, "status") === "suspended" ? "suspended" : "active";
  const reason = str(fd, "reason", 300);
  if (!UUID_RE.test(sellerId)) go("sellers", "err", "بائع غير صالح");
  const [updatedSeller] = await db
    .update(sellers)
    .set({ status, suspendedReason: status === "suspended" ? reason : "", updatedAt: new Date() })
    .where(eq(sellers.id, sellerId))
    .returning({ userId: sellers.userId });
  await db.update(stores).set({ status, updatedAt: new Date() }).where(eq(stores.sellerId, sellerId));
  if (updatedSeller) {
    await db
      .update(shops)
      .set({ status: status === "active" ? "approved" : "suspended", updatedAt: new Date() })
      .where(eq(shops.ownerId, updatedSeller.userId));
  }
  await audit(actor.id, `seller.${status}`, "seller", sellerId, { reason });
  done("sellers", status === "suspended" ? "تم إيقاف البائع ومتجره" : "تم تفعيل البائع ومتجره");
}

export async function setSellerCommissionAction(fd: FormData) {
  const actor = await owner();
  const sellerId = str(fd, "sellerId", 40);
  const bps = parsePercentToBps(str(fd, "commission", 10));
  if (!UUID_RE.test(sellerId) || Number.isNaN(bps)) go("sellers", "err", "قيمة غير صالحة");
  await db.update(sellers).set({ commissionRateBps: bps, updatedAt: new Date() }).where(eq(sellers.id, sellerId));
  await audit(actor.id, "seller.commission", "seller", sellerId, { bps });
  done("sellers", "تم تحديث عمولة البائع (تطبق على الطلبات الجديدة)");
}

// ---------------------------------------------------------------------------
// Products moderation
// ---------------------------------------------------------------------------
export async function reviewProductAction(fd: FormData) {
  const actor = await owner();
  const id = str(fd, "id", 40);
  const decision = str(fd, "decision");
  const reason = str(fd, "reason", 500);
  if (!UUID_RE.test(id)) go("products", "err", "منتج غير صالح");
  const status = decision === "approve" ? "approved" : decision === "pause" ? "paused" : "rejected";
  if (status === "rejected" && reason.length < 3) go("products", "err", "اكتب سبب الرفض ليظهر للبائع");
  await db
    .update(products)
    .set({ status, isActive: status === "approved", rejectionReason: status === "approved" ? "" : reason, updatedAt: new Date() })
    .where(eq(products.id, id));
  await audit(actor.id, `product.${status}`, "product", id, { reason });
  done("products", status === "approved" ? "تم نشر المنتج" : status === "paused" ? "تم إيقاف المنتج" : "تم رفض المنتج");
}

export async function addCategoryAction(fd: FormData) {
  await owner();
  const nameAr = str(fd, "nameAr", 40);
  const slug = slugify(str(fd, "slug", 40));
  const icon = str(fd, "icon", 8) || "🎁";
  if (nameAr.length < 2 || slug.length < 2) go("products", "err", "اكتب اسم التصنيف ورابطاً إنجليزياً");
  await db.insert(productCategories).values({ nameAr, slug, icon, sortOrder: 50 }).onConflictDoNothing();
  done("products", "تمت إضافة التصنيف");
}

export async function setReviewVisibilityAction(fd: FormData) {
  await owner();
  const id = str(fd, "id", 40);
  if (!UUID_RE.test(id)) go("products", "err", "تقييم غير صالح");
  const [r] = await db.select().from(productReviews).where(eq(productReviews.id, id)).limit(1);
  if (!r) go("products", "err", "التقييم غير موجود");
  await db.update(productReviews).set({ isVisible: !r.isVisible }).where(eq(productReviews.id, id));
  await refreshRatings(r.productId, r.storeId);
  done("products", r.isVisible ? "تم إخفاء التقييم" : "تم إظهار التقييم");
}

// ---------------------------------------------------------------------------
// Orders & payments (manual verification)
// ---------------------------------------------------------------------------
export async function confirmPaymentAction(fd: FormData) {
  const actor = await owner();
  const id = str(fd, "orderId", 40);
  if (!UUID_RE.test(id)) go("orders", "err", "طلب غير صالح");
  let error = "";
  try {
    await confirmOrderPayment(id, actor.id, str(fd, "note", 500));
  } catch (e) {
    error = e instanceof FinanceError ? e.message : "تعذر تأكيد الدفع";
  }
  if (error) go("orders", "err", error);
  done("orders", "تم تأكيد استلام المبلغ وتسجيل العمولات وأرباح البائع");
}

export async function rejectPaymentAction(fd: FormData) {
  const actor = await owner();
  const id = str(fd, "orderId", 40);
  const note = str(fd, "note", 500);
  if (!UUID_RE.test(id)) go("orders", "err", "طلب غير صالح");
  const updated = await db
    .update(orders)
    .set({ status: "failed", adminNote: note || "لم يتم العثور على التحويل", reviewedBy: actor.id, reviewedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(orders.id, id), inArray(orders.status, ["pending", "under_review"])))
    .returning({ id: orders.id });
  if (!updated[0]) go("orders", "err", "لا يمكن رفض هذا الطلب");
  await audit(actor.id, "order.payment_rejected", "order", id, { note });
  done("orders", "تم رفض الدفع");
}

export async function refundOrderAction(fd: FormData) {
  const actor = await owner();
  const id = str(fd, "orderId", 40);
  const note = str(fd, "note", 500);
  if (!UUID_RE.test(id)) go("orders", "err", "طلب غير صالح");
  if (note.length < 3) go("orders", "err", "اكتب سبب الاسترداد");
  let error = "";
  try {
    await refundOrder(id, actor.id, note);
  } catch (e) {
    error = e instanceof FinanceError ? e.message : "تعذر الاسترداد";
  }
  if (error) go("orders", "err", error);
  done("orders", "تم الاسترداد وعكس أرباح البائع");
}

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------
export async function withdrawalDecisionAction(fd: FormData) {
  const actor = await owner();
  const id = str(fd, "id", 40);
  const decision = str(fd, "decision");
  if (!UUID_RE.test(id) || !["approve", "reject", "paid"].includes(decision)) go("finance", "err", "طلب غير صالح");
  let error = "";
  try {
    await reviewWithdrawal(id, actor.id, decision as "approve" | "reject" | "paid", str(fd, "note", 500), str(fd, "transferReference", 120));
  } catch (e) {
    error = e instanceof FinanceError ? e.message : "تعذر تنفيذ العملية";
  }
  if (error) go("finance", "err", error);
  done("finance", decision === "paid" ? "تم تسجيل التحويل" : decision === "approve" ? "تمت الموافقة على السحب" : "تم رفض السحب وإرجاع المبلغ للرصيد المتاح");
}

export async function manualAdjustmentAction(fd: FormData) {
  const actor = await owner();
  const sellerId = str(fd, "sellerId", 40);
  const raw = str(fd, "amount", 20);
  const negative = raw.startsWith("-");
  const cents = parseMoneyToCents(negative ? raw.slice(1) : raw);
  if (!UUID_RE.test(sellerId) || cents == null || cents === 0) go("finance", "err", "بيانات التسوية غير صالحة");
  let error = "";
  try {
    await manualAdjustment(sellerId, negative ? -cents : cents, str(fd, "note", 300), actor.id);
  } catch (e) {
    error = e instanceof FinanceError ? e.message : "تعذرت التسوية";
  }
  if (error) go("finance", "err", error);
  done("finance", "تم تسجيل التسوية في سجل المحفظة");
}

export async function releaseEarningsAction(fd: FormData) {
  const actor = await owner();
  const force = str(fd, "force") === "1";
  const count = await releaseMaturedEarnings(undefined, force);
  await audit(actor.id, "earnings.release", "commission", "", { count, force });
  done("finance", `تم تحويل ${count} عمولة إلى الرصيد المتاح`);
}

export async function saveMarketSettingsAction(fd: FormData) {
  const actor = await owner();
  const bps = parsePercentToBps(str(fd, "commission", 10));
  const hold = Math.round(Number(str(fd, "holdDays", 5)));
  const minW = parseMoneyToCents(str(fd, "minWithdrawal", 20) || "0");
  const instructions = str(fd, "paymentInstructions", 1500);
  if (bps == null || Number.isNaN(bps)) go("settings", "err", "نسبة العمولة غير صالحة");
  if (!Number.isInteger(hold) || hold < 0 || hold > 90) go("settings", "err", "مدة التعليق بين 0 و 90 يوماً");
  if (minW == null) go("settings", "err", "الحد الأدنى للسحب غير صالح");
  if (instructions.length < 10) go("settings", "err", "اكتب تعليمات الدفع");
  const entries: [string, unknown][] = [
    ["default_commission_bps", bps],
    ["earnings_hold_days", hold],
    ["min_withdrawal_cents", minW],
    ["payment_instructions", instructions],
  ];
  for (const [key, value] of entries) {
    await db
      .insert(platformSettings)
      .values({ key, value, updatedBy: actor.id })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedBy: actor.id, updatedAt: new Date() } });
  }
  // Keep SQL buy_product() config table in sync with marketplace settings.
  for (const [key, value] of [
    ["default_commission_bps", bps],
    ["earnings_hold_days", hold],
  ] as [string, number][]) {
    await db
      .insert(appConfig)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: appConfig.key, set: { value, updatedAt: new Date() } });
  }
  await audit(actor.id, "market.settings", "platform_settings", "", { bps, hold, minW });
  done("settings", "تم حفظ إعدادات السوق");
}

// ---------------------------------------------------------------------------
// Coupons (platform-wide or for a specific seller)
// ---------------------------------------------------------------------------
export async function saveCouponAction(fd: FormData) {
  const actor = await owner();
  const code = normalizeCouponCode(fd.get("code"));
  const sellerId = str(fd, "sellerId", 40);
  const discountType = str(fd, "discountType") === "fixed" ? "fixed" : "percent";
  const rawValue = str(fd, "value", 20);
  const value = discountType === "percent" ? Math.round(Number(rawValue)) : parseMoneyToCents(rawValue);
  const minOrderCents = parseMoneyToCents(str(fd, "minOrder", 20) || "0") ?? 0;
  const maxDiscountRaw = str(fd, "maxDiscount", 20);
  const maxDiscountCents = maxDiscountRaw ? parseMoneyToCents(maxDiscountRaw) : null;
  const startsAt = parseDate(str(fd, "startsAt", 40));
  const expiresAt = parseDate(str(fd, "expiresAt", 40));
  const maxUsesRaw = str(fd, "maxUses", 10);
  const maxUses = maxUsesRaw ? Math.round(Number(maxUsesRaw)) : null;
  const maxUsesPerUser = Math.max(1, Math.round(Number(str(fd, "maxUsesPerUser", 10) || "1")) || 1);
  const productIds = fd.getAll("productIds").map(String).filter((v) => UUID_RE.test(v)).slice(0, 200);

  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) go("coupons", "err", "الكود لازم يكون 3-30 حرف إنجليزي/أرقام");
  if (value == null || !Number.isFinite(value) || value <= 0) go("coupons", "err", "قيمة الخصم غير صالحة");
  if (discountType === "percent" && value > 100) go("coupons", "err", "النسبة لا تتجاوز 100%");
  if (startsAt === "invalid" || expiresAt === "invalid") go("coupons", "err", "تاريخ غير صالح");
  if (maxUses != null && (!Number.isInteger(maxUses) || maxUses < 1)) go("coupons", "err", "عدد الاستخدامات غير صالح");
  if (sellerId && !UUID_RE.test(sellerId)) go("coupons", "err", "بائع غير صالح");
  const [dupe] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (dupe) go("coupons", "err", "الكود مستخدم بالفعل");

  await db.insert(coupons).values({
    code,
    scope: sellerId ? "seller" : "platform",
    sellerId: sellerId || null,
    discountType,
    value: value as number,
    minOrderCents,
    maxDiscountCents,
    productIds,
    startsAt: startsAt as Date | null,
    expiresAt: expiresAt as Date | null,
    maxUses,
    maxUsesPerUser,
    createdBy: actor.id,
  });
  await audit(actor.id, "coupon.create", "coupon", code);
  done("coupons", "تم إنشاء الكوبون");
}

export async function toggleCouponAction(fd: FormData) {
  await owner();
  const id = str(fd, "id", 40);
  if (!UUID_RE.test(id)) go("coupons", "err", "كوبون غير صالح");
  const [c] = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
  if (!c) go("coupons", "err", "الكوبون غير موجود");
  await db.update(coupons).set({ isActive: !c.isActive }).where(eq(coupons.id, id));
  done("coupons", c.isActive ? "تم إيقاف الكوبون" : "تم تفعيل الكوبون");
}
