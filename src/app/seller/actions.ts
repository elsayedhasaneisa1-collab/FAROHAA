"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { coupons, productCategories, products, sellers, shops, stores } from "@/db/schema";
import { createWithdrawalRequest, FinanceError } from "@/lib/finance";
import { normalizeCouponCode, parseMoneyToCents, requireActiveSeller, slugify, UUID_RE, type SellerContext } from "@/lib/marketplace";
import { uploadAndRecordImage } from "@/lib/storage";
import { isTemplateId } from "@/lib/templates";
import { OCCASIONS } from "@/lib/gifts";

function str(fd: FormData, key: string, max = 2000): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}
function withMsg(path: string, kind: "ok" | "err", msg: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`;
}

async function sellerOrRedirect(): Promise<SellerContext> {
  try {
    return await requireActiveSeller();
  } catch (e) {
    redirect(e instanceof Error && e.message === "SELLER_SUSPENDED" ? "/seller?err=" + encodeURIComponent("متجرك موقوف حالياً من الإدارة.") : "/sell");
  }
}

async function uploadMany(
  userId: string,
  files: FormDataEntryValue[],
  max: number,
  purpose: "product_image" | "design_file" = "product_image",
): Promise<string[]> {
  const urls: string[] = [];
  for (const f of files) {
    if (!(f instanceof File) || f.size === 0) continue;
    if (urls.length >= max) break;
    const uploaded = await uploadAndRecordImage({ userId, file: f, purpose });
    urls.push(uploaded.url);
  }
  return urls;
}

function parseDate(raw: string): Date | null | "invalid" {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
export async function saveProductAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const id = str(fd, "id", 40);
  const isEdit = UUID_RE.test(id);
  const formPath = isEdit ? `/seller/products/${id}` : "/seller/products/new";

  let existing: typeof products.$inferSelect | undefined;
  if (isEdit) {
    [existing] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.sellerId, ctx.seller.id), isNull(products.deletedAt)))
      .limit(1);
    if (!existing) redirect(withMsg("/seller/products", "err", "المنتج غير موجود."));
  }

  const title = str(fd, "title", 120);
  const description = str(fd, "description", 4000);
  const occasion = OCCASIONS.includes(str(fd, "occasion")) ? str(fd, "occasion") : "مناسبة خاصة";
  const categoryId = str(fd, "categoryId", 40);
  const baseTemplate = isTemplateId(str(fd, "baseTemplate")) ? str(fd, "baseTemplate") : "royal";
  const features = str(fd, "features", 3000).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 15);
  const previewVideoUrl = str(fd, "previewVideoUrl", 500);
  const priceCents = parseMoneyToCents(fd.get("price"));
  const saleRaw = str(fd, "salePrice", 20);
  const salePriceCents = saleRaw ? parseMoneyToCents(saleRaw) : null;
  const saleStartsAt = parseDate(str(fd, "saleStartsAt", 40));
  const saleEndsAt = parseDate(str(fd, "saleEndsAt", 40));
  const intent = str(fd, "intent") === "draft" ? "draft" : "pending";

  let error = "";
  if (title.length < 3) error = "اسم الهدية لازم يكون 3 حروف على الأقل.";
  else if (description.length < 20) error = "اكتب وصفاً لا يقل عن 20 حرفاً.";
  else if (priceCents == null) error = "اكتب سعراً صحيحاً.";
  else if (saleRaw && salePriceCents == null) error = "سعر التخفيض غير صالح.";
  else if (salePriceCents != null && salePriceCents >= priceCents) error = "سعر التخفيض لازم يكون أقل من السعر الأساسي.";
  else if (saleStartsAt === "invalid" || saleEndsAt === "invalid") error = "تاريخ العرض غير صالح.";
  else if (saleStartsAt && saleEndsAt && saleEndsAt <= saleStartsAt) error = "تاريخ نهاية العرض لازم يكون بعد البداية.";
  else if (previewVideoUrl && !/^https:\/\//i.test(previewVideoUrl)) error = "رابط فيديو المعاينة لازم يبدأ بـ https.";
  if (!error && categoryId) {
    if (!UUID_RE.test(categoryId)) error = "التصنيف غير صالح.";
    else {
      const [cat] = await db.select({ id: productCategories.id }).from(productCategories).where(eq(productCategories.id, categoryId)).limit(1);
      if (!cat) error = "التصنيف غير موجود.";
    }
  }
  if (error) redirect(withMsg(formPath, "err", error));

  // Keep only previously-saved URLs that belong to this product (never trust arbitrary URLs).
  const keepImages = fd.getAll("keepImages").map(String).filter((u) => existing?.images.includes(u));
  const keepDesigns = fd.getAll("keepDesigns").map(String).filter((u) => existing?.designFiles.includes(u));
  let newImages: string[] = [];
  let newDesigns: string[] = [];
  try {
    newImages = await uploadMany(ctx.user.id, fd.getAll("images"), Math.max(0, 8 - keepImages.length), "product_image");
    newDesigns = await uploadMany(ctx.user.id, fd.getAll("designs"), Math.max(0, 8 - keepDesigns.length), "design_file");
  } catch (e) {
    redirect(withMsg(formPath, "err", e instanceof Error ? e.message : "تعذر رفع الملفات."));
  }
  const images = [...keepImages, ...newImages];
  if (intent === "pending" && images.length === 0) redirect(withMsg(formPath, "err", "أضف صورة واحدة على الأقل قبل الإرسال للمراجعة."));

  const designFiles = [...keepDesigns, ...newDesigns];
  const values = {
    title,
    description,
    occasion,
    categoryId: categoryId || null,
    baseTemplate,
    features,
    previewVideoUrl,
    images,
    designFiles,
    // The paid deliverable lives in the private farha-media bucket.
    downloadFileUrl: designFiles[0] ?? (existing && existing.designFiles.length === 0 ? existing.downloadFileUrl : ""),
    isOneTime: str(fd, "isOneTime") === "1",
    isActive: true,
    priceCents: priceCents as number,
    salePriceCents,
    saleStartsAt: saleStartsAt as Date | null,
    saleEndsAt: saleEndsAt as Date | null,
    // Any edit requires a fresh admin approval before (re)publishing.
    status: intent as "draft" | "pending",
    rejectionReason: "",
    updatedAt: new Date(),
  };

  if (existing) {
    await db.update(products).set(values).where(and(eq(products.id, existing.id), eq(products.sellerId, ctx.seller.id)));
  } else {
    const slug = `${slugify(title) || "gift"}-${randomBytes(3).toString("hex")}`;
    let [shopRow] = await db.select({ id: shops.id }).from(shops).where(eq(shops.ownerId, ctx.user.id)).limit(1);
    if (!shopRow) {
      const [createdShop] = await db
        .insert(shops)
        .values({
          id: ctx.store.id,
          ownerId: ctx.user.id,
          name: ctx.store.name,
          slug: ctx.store.slug,
          status: ctx.store.status === "active" && ctx.seller.status === "active" ? "approved" : "suspended",
          approvedAt: ctx.seller.approvedAt,
        })
        .onConflictDoNothing()
        .returning({ id: shops.id });
      shopRow = createdShop ?? (await db.select({ id: shops.id }).from(shops).where(eq(shops.ownerId, ctx.user.id)).limit(1))[0];
    }
    await db.insert(products).values({ ...values, slug, sellerId: ctx.seller.id, storeId: ctx.store.id, shopId: shopRow?.id ?? null });
  }
  revalidatePath("/seller/products");
  revalidatePath("/owner/market");
  redirect(withMsg("/seller/products", "ok", intent === "draft" ? "تم حفظ المسودة." : "تم إرسال المنتج لمراجعة الإدارة قبل النشر."));
}

async function ownProduct(ctx: SellerContext, id: string) {
  if (!UUID_RE.test(id)) return null;
  const [p] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.sellerId, ctx.seller.id), isNull(products.deletedAt)))
    .limit(1);
  return p ?? null;
}

export async function setProductPauseAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const p = await ownProduct(ctx, str(fd, "id", 40));
  const pause = str(fd, "pause") === "1";
  if (!p) redirect(withMsg("/seller/products", "err", "المنتج غير موجود."));
  if (pause && p.status !== "approved") redirect(withMsg("/seller/products", "err", "يمكن إيقاف المنتجات المنشورة فقط."));
  if (!pause && p.status !== "paused") redirect(withMsg("/seller/products", "err", "المنتج ليس موقوفاً."));
  await db.update(products).set({ status: pause ? "paused" : "approved", isActive: !pause, updatedAt: new Date() }).where(eq(products.id, p.id));
  revalidatePath("/seller/products");
  revalidatePath("/marketplace");
  redirect(withMsg("/seller/products", "ok", pause ? "تم إيقاف المنتج." : "تمت إعادة نشر المنتج."));
}

/** Soft delete keeps order/commission history intact. */
export async function deleteProductAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const p = await ownProduct(ctx, str(fd, "id", 40));
  if (!p) redirect(withMsg("/seller/products", "err", "المنتج غير موجود."));
  await db.update(products).set({ deletedAt: new Date(), status: "paused", isActive: false, updatedAt: new Date() }).where(eq(products.id, p.id));
  revalidatePath("/seller/products");
  revalidatePath("/marketplace");
  redirect(withMsg("/seller/products", "ok", "تم حذف المنتج."));
}

// ---------------------------------------------------------------------------
// Store settings
// ---------------------------------------------------------------------------
export async function updateStoreAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const name = str(fd, "name", 60);
  const description = str(fd, "description", 1500);
  const payoutMethod = str(fd, "payoutMethod", 40);
  const payoutDetails = str(fd, "payoutDetails", 300);
  if (name.length < 2) redirect(withMsg("/seller/store", "err", "اسم المتجر قصير."));
  let logoUrl = ctx.store.logoUrl;
  let bannerUrl = ctx.store.bannerUrl;
  try {
    const [logo] = await uploadMany(ctx.user.id, fd.getAll("logo"), 1);
    const [banner] = await uploadMany(ctx.user.id, fd.getAll("banner"), 1);
    if (logo) logoUrl = logo;
    if (banner) bannerUrl = banner;
  } catch (e) {
    redirect(withMsg("/seller/store", "err", e instanceof Error ? e.message : "تعذر رفع الصورة."));
  }
  await db.update(stores).set({ name, description, logoUrl, bannerUrl, updatedAt: new Date() }).where(eq(stores.id, ctx.store.id));
  await db.update(shops).set({ name, updatedAt: new Date() }).where(eq(shops.ownerId, ctx.user.id));
  await db.update(sellers).set({ payoutMethod, payoutDetails, updatedAt: new Date() }).where(eq(sellers.id, ctx.seller.id));
  revalidatePath(`/stores/${ctx.store.slug}`);
  redirect(withMsg("/seller/store", "ok", "تم حفظ بيانات المتجر."));
}

// ---------------------------------------------------------------------------
// Withdrawals (funds are reserved atomically server-side)
// ---------------------------------------------------------------------------
export async function requestWithdrawalAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const amount = parseMoneyToCents(fd.get("amount"));
  const method = str(fd, "method", 40) || ctx.seller.payoutMethod;
  const details = str(fd, "details", 300) || ctx.seller.payoutDetails;
  if (amount == null || amount <= 0) redirect(withMsg("/seller/wallet", "err", "اكتب مبلغاً صحيحاً."));
  if (!method || details.length < 5) redirect(withMsg("/seller/wallet", "err", "اكتب وسيلة وبيانات التحويل."));
  let error = "";
  try {
    await createWithdrawalRequest(ctx.seller.id, amount, method, details);
  } catch (e) {
    error = e instanceof FinanceError ? e.message : "تعذر إنشاء طلب السحب.";
  }
  if (error) redirect(withMsg("/seller/wallet", "err", error));
  revalidatePath("/owner/market");
  redirect(withMsg("/seller/wallet", "ok", "تم إرسال طلب السحب وحجز المبلغ لحين مراجعة الإدارة."));
}

// ---------------------------------------------------------------------------
// Seller coupons (scoped to the seller's own products only)
// ---------------------------------------------------------------------------
export async function saveSellerCouponAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const code = normalizeCouponCode(fd.get("code"));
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
  const requested = fd.getAll("productIds").map(String).filter((v) => UUID_RE.test(v));

  let error = "";
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) error = "الكود لازم يكون 3-30 حرف إنجليزي/أرقام.";
  else if (value == null || !Number.isFinite(value) || value <= 0) error = "قيمة الخصم غير صالحة.";
  else if (discountType === "percent" && value > 100) error = "النسبة لا تتجاوز 100%.";
  else if (startsAt === "invalid" || expiresAt === "invalid") error = "تاريخ غير صالح.";
  else if (maxUses != null && (!Number.isInteger(maxUses) || maxUses < 1)) error = "عدد الاستخدامات غير صالح.";
  else {
    const [dupe] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
    if (dupe) error = "الكود مستخدم بالفعل.";
  }
  if (error) redirect(withMsg("/seller/coupons", "err", error));

  const productIds = requested.length
    ? (await db.select({ id: products.id }).from(products).where(and(eq(products.sellerId, ctx.seller.id), inArray(products.id, requested)))).map((r) => r.id)
    : [];

  await db.insert(coupons).values({
    code,
    scope: "seller",
    sellerId: ctx.seller.id,
    discountType,
    value: value as number,
    minOrderCents,
    maxDiscountCents,
    productIds,
    startsAt: startsAt as Date | null,
    expiresAt: expiresAt as Date | null,
    maxUses,
    maxUsesPerUser,
    createdBy: ctx.user.id,
  });
  redirect(withMsg("/seller/coupons", "ok", "تم إنشاء الكوبون."));
}

export async function toggleSellerCouponAction(fd: FormData): Promise<void> {
  const ctx = await sellerOrRedirect();
  const id = str(fd, "id", 40);
  if (!UUID_RE.test(id)) redirect("/seller/coupons");
  const [c] = await db.select().from(coupons).where(and(eq(coupons.id, id), eq(coupons.sellerId, ctx.seller.id))).limit(1);
  if (!c) redirect(withMsg("/seller/coupons", "err", "الكوبون غير موجود."));
  await db.update(coupons).set({ isActive: !c.isActive }).where(eq(coupons.id, c.id));
  redirect(withMsg("/seller/coupons", "ok", c.isActive ? "تم إيقاف الكوبون." : "تم تفعيل الكوبون."));
}
