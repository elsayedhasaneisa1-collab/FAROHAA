import Link from "next/link";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { ArrowRight, BadgePercent, Banknote, LayoutDashboard, Package, ReceiptText, Settings, Store, Users } from "lucide-react";
import { db } from "@/db";
import {
  coupons,
  orderItems,
  orders,
  productCategories,
  productReviews,
  products,
  sellerApplications,
  sellers,
  sellerWallets,
  stores,
  users,
  sellerWalletTransactions,
  withdrawalRequests,
} from "@/db/schema";
import { SubmitButton } from "@/components/market/client";
import { Flash, StatusChip } from "@/components/market/ui";
import { StatCard } from "@/components/ui";
import {
  addCategoryAction,
  confirmPaymentAction,
  manualAdjustmentAction,
  refundOrderAction,
  rejectPaymentAction,
  releaseEarningsAction,
  reviewApplicationAction,
  reviewProductAction,
  saveCouponAction,
  saveMarketSettingsAction,
  setReviewVisibilityAction,
  setSellerCommissionAction,
  setSellerStatusAction,
  toggleCouponAction,
  withdrawalDecisionAction,
} from "@/app/owner/market-actions";
import { getOwnerAccess } from "@/lib/owner";
import { releaseMaturedEarnings } from "@/lib/finance";
import {
  bpsToPercent,
  effectivePriceCents,
  formatDateAr,
  formatMoney,
  getMarketSettings,
  ORDER_STATUS_LABELS,
  PRODUCT_STATUS_LABELS,
  WITHDRAWAL_STATUS_LABELS,
} from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

const TABS = [
  { id: "overview", label: "الإحصائيات", icon: LayoutDashboard },
  { id: "sellers", label: "البائعون", icon: Store },
  { id: "products", label: "المنتجات", icon: Package },
  { id: "orders", label: "الطلبات", icon: ReceiptText },
  { id: "customers", label: "العملاء", icon: Users },
  { id: "finance", label: "الأرباح والسحب", icon: Banknote },
  { id: "coupons", label: "الكوبونات", icon: BadgePercent },
  { id: "settings", label: "إعدادات السوق", icon: Settings },
] as const;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const pct = (bps: number | null) => (bps == null ? "" : String(bps / 100));

export default async function OwnerMarketPage({ searchParams }: { searchParams: SP }) {
  const access = await getOwnerAccess();
  if (!access.allowed) return null;
  const sp = await searchParams;
  const tab = TABS.some((t) => t.id === one(sp.tab)) ? one(sp.tab) : "overview";
  const settings = await getMarketSettings();

  return (
    <main className="page-enter mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/owner" className="inline-flex items-center gap-1 text-sm font-bold text-ink-soft hover:underline"><ArrowRight className="size-4" /> لوحة المالك</Link>
          <h1 className="font-display text-[clamp(2.2rem,6vw,3.4rem)] leading-tight">إدارة السوق متعدد البائعين</h1>
        </div>
        <Link href="/marketplace" className="btn btn-white btn-sm" target="_blank">عرض السوق</Link>
      </div>
      <nav className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <Link key={id} href={`/owner/market?tab=${id}`} className={`flex shrink-0 items-center gap-2 rounded-2xl border-2 px-4 py-2.5 font-bold ${tab === id ? "border-ink bg-lime shadow-hard-sm" : "border-ink/20 bg-white hover:border-ink"}`}>
            <Icon className="size-4" /> {label}
          </Link>
        ))}
      </nav>
      <Flash ok={sp.ok} err={sp.err} />
      {tab === "overview" ? <Overview /> : null}
      {tab === "sellers" ? <SellersTab defaultBps={settings.defaultCommissionBps} /> : null}
      {tab === "products" ? <ProductsTab /> : null}
      {tab === "orders" ? <OrdersTab status={one(sp.status)} /> : null}
      {tab === "customers" ? <CustomersTab /> : null}
      {tab === "finance" ? <FinanceTab /> : null}
      {tab === "coupons" ? <CouponsTab /> : null}
      {tab === "settings" ? (
        <form action={saveMarketSettingsAction} className="card grid max-w-2xl gap-4 bg-white p-6">
          <h2 className="font-display text-2xl">إعدادات العمولة والدفع</h2>
          <div><label className="label">نسبة عمولة المنصة الافتراضية (%)</label><input name="commission" inputMode="decimal" required defaultValue={pct(settings.defaultCommissionBps)} className="field" /></div>
          <div><label className="label">مدة تعليق الأرباح قبل إتاحتها (أيام)</label><input name="holdDays" inputMode="numeric" required defaultValue={settings.earningsHoldDays} className="field" /></div>
          <div><label className="label">الحد الأدنى للسحب (ج.م)</label><input name="minWithdrawal" inputMode="decimal" required defaultValue={settings.minWithdrawalCents / 100} className="field" /></div>
          <div><label className="label">تعليمات الدفع التي تظهر للمشتري</label><textarea name="paymentInstructions" rows={5} required defaultValue={settings.paymentInstructions} className="field" /></div>
          <SubmitButton className="btn btn-flame">حفظ الإعدادات</SubmitButton>
          <p className="text-xs font-bold text-muted">تغيير العمولة يطبق على الطلبات الجديدة فقط؛ الطلبات السابقة تحتفظ بالنسبة المسجلة وقت الشراء.</p>
        </form>
      ) : null}
    </main>
  );
}

async function Overview() {
  await releaseMaturedEarnings();
  const result = await db.execute(sql`
    SELECT
      (SELECT coalesce(sum(total_cents),0) FROM orders WHERE status IN ('paid','completed'))::bigint AS gmv,
      (SELECT coalesce(sum(oi.platform_fee_cents),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status IN ('paid','completed'))::bigint AS platform,
      (SELECT coalesce(sum(oi.seller_net_cents),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status IN ('paid','completed'))::bigint AS seller_net,
      (SELECT coalesce(sum(oi.platform_fee_cents),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status IN ('paid','completed') AND o.paid_at >= date_trunc('month', now()))::bigint AS platform_month,
      (SELECT count(*) FROM orders WHERE status IN ('paid','completed'))::int AS paid_orders,
      (SELECT count(*) FROM orders WHERE status = 'under_review')::int AS review_orders,
      (SELECT count(*) FROM orders WHERE status = 'pending')::int AS pending_orders,
      (SELECT count(*) FROM seller_applications WHERE status = 'pending')::int AS apps,
      (SELECT count(*) FROM products WHERE status = 'pending' AND deleted_at IS NULL)::int AS pending_products,
      (SELECT count(*) FROM withdrawal_requests WHERE status IN ('pending','approved'))::int AS withdrawals,
      (SELECT count(*) FROM sellers WHERE status = 'active')::int AS sellers,
      (SELECT count(*) FROM products WHERE status = 'approved' AND deleted_at IS NULL)::int AS live_products,
      (SELECT count(DISTINCT user_id) FROM orders)::int AS customers,
      (SELECT coalesce(sum(pending_cents),0) FROM seller_wallets)::bigint AS w_pending,
      (SELECT coalesce(sum(available_cents),0) FROM seller_wallets)::bigint AS w_available,
      (SELECT coalesce(sum(reserved_cents),0) FROM seller_wallets)::bigint AS w_reserved,
      (SELECT coalesce(sum(withdrawn_cents),0) FROM seller_wallets)::bigint AS w_withdrawn
  `);
  const r = ((result as unknown as { rows: Record<string, string | number>[] }).rows ?? [])[0] ?? {};
  const n = (k: string) => Number(r[k] ?? 0);
  const top = await db
    .select({ name: stores.name, slug: stores.slug, net: sql<number>`coalesce(sum(${orderItems.paidCents}),0)::int`, fee: sql<number>`coalesce(sum(${orderItems.platformFeeCents}),0)::int`, count: sql<number>`count(*)::int` })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(stores, eq(stores.id, orderItems.storeId))
    .where(inArray(orders.status, ["paid", "completed"]))
    .groupBy(stores.name, stores.slug)
    .orderBy(desc(sql`sum(${orderItems.paidCents})`))
    .limit(8);

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="إجمالي المبيعات (GMV)" value={formatMoney(n("gmv"))} hint={`${n("paid_orders")} طلب مدفوع`} tone="bg-lilac" />
        <StatCard label="إيرادات المنصة (عمولات)" value={formatMoney(n("platform"))} hint={`هذا الشهر ${formatMoney(n("platform_month"))}`} tone="bg-lime" />
        <StatCard label="أرباح البائعين" value={formatMoney(n("seller_net"))} tone="bg-mint" />
        <StatCard label="بائعون / منتجات منشورة" value={`${n("sellers")} / ${n("live_products")}`} hint={`${n("customers")} عميل اشترى`} tone="bg-peach" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/owner/market?tab=orders&status=under_review"><StatCard label="مدفوعات تحتاج مراجعة" value={String(n("review_orders"))} hint={`${n("pending_orders")} بانتظار الدفع`} tone="bg-sky" /></Link>
        <Link href="/owner/market?tab=sellers"><StatCard label="طلبات انضمام" value={String(n("apps"))} /></Link>
        <Link href="/owner/market?tab=products"><StatCard label="منتجات بانتظار الموافقة" value={String(n("pending_products"))} /></Link>
        <Link href="/owner/market?tab=finance"><StatCard label="طلبات سحب مفتوحة" value={String(n("withdrawals"))} /></Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="أرصدة معلقة" value={formatMoney(n("w_pending"))} />
        <StatCard label="أرصدة متاحة" value={formatMoney(n("w_available"))} />
        <StatCard label="قيد السحب" value={formatMoney(n("w_reserved"))} />
        <StatCard label="إجمالي المسحوب" value={formatMoney(n("w_withdrawn"))} />
      </div>
      <section className="card bg-white p-5">
        <h2 className="font-display text-2xl">أفضل المتاجر مبيعاً</h2>
        <ul className="mt-3 grid gap-2">
          {top.map((t) => (
            <li key={t.slug} className="flex flex-wrap justify-between gap-2 rounded-2xl border-2 border-ink bg-paper p-3 font-bold">
              <Link href={`/stores/${t.slug}`} className="hover:underline">{t.name}</Link>
              <span className="tabular-nums">{t.count} طلب · {formatMoney(t.net)} · عمولة {formatMoney(t.fee)}</span>
            </li>
          ))}
          {!top.length ? <li className="font-bold text-muted">لا توجد مبيعات بعد.</li> : null}
        </ul>
      </section>
    </div>
  );
}

async function SellersTab({ defaultBps }: { defaultBps: number }) {
  const [apps, list] = await Promise.all([
    db
      .select({ app: sellerApplications, name: users.name, email: users.email })
      .from(sellerApplications)
      .innerJoin(users, eq(users.id, sellerApplications.userId))
      .where(eq(sellerApplications.status, "pending"))
      .orderBy(sellerApplications.createdAt),
    db
      .select({ seller: sellers, store: stores, name: users.name, email: users.email, wallet: sellerWallets })
      .from(sellers)
      .innerJoin(stores, eq(stores.sellerId, sellers.id))
      .innerJoin(users, eq(users.id, sellers.userId))
      .leftJoin(sellerWallets, eq(sellerWallets.sellerId, sellers.id))
      .orderBy(desc(sellers.createdAt)),
  ]);
  return (
    <div className="grid gap-8">
      <section>
        <h2 className="font-display text-3xl">طلبات الانضمام ({apps.length})</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {apps.map(({ app, name, email }) => (
            <article key={app.id} className="card bg-white p-5">
              <p className="font-display text-2xl">{app.storeName}</p>
              <p dir="ltr" className="text-start text-sm font-bold text-muted">/stores/{app.storeSlug}</p>
              <p className="mt-2 text-sm font-bold">{name} · <span dir="ltr">{email}</span> · <span dir="ltr">{app.phone}</span></p>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink-soft">{app.description}</p>
              {app.portfolioUrl ? <a href={app.portfolioUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm font-bold underline">معرض الأعمال</a> : null}
              <form action={reviewApplicationAction} className="mt-4 grid gap-2">
                <input type="hidden" name="id" value={app.id} />
                <div className="grid grid-cols-2 gap-2">
                  <input name="commission" inputMode="decimal" className="field" placeholder={`عمولة خاصة % (افتراضي ${defaultBps / 100})`} />
                  <input name="note" className="field" placeholder="ملاحظة (سبب الرفض)" />
                </div>
                <div className="flex gap-2">
                  <SubmitButton name="decision" value="approve" className="btn btn-lime btn-sm flex-1">موافقة وتفعيل المتجر</SubmitButton>
                  <SubmitButton name="decision" value="reject" className="btn btn-white btn-sm">رفض</SubmitButton>
                </div>
              </form>
            </article>
          ))}
          {!apps.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد طلبات جديدة.</p> : null}
        </div>
      </section>
      <section>
        <h2 className="font-display text-3xl">البائعون والمتاجر ({list.length})</h2>
        <div className="mt-3 grid gap-3">
          {list.map(({ seller, store, name, email, wallet }) => (
            <article key={seller.id} className={`card grid gap-3 p-4 lg:grid-cols-[1.2fr_1fr_1.2fr] ${seller.status === "active" ? "bg-white" : "bg-rose"}`}>
              <div className="min-w-0">
                <Link href={`/stores/${store.slug}`} target="_blank" className="font-display text-2xl hover:underline">{store.name}</Link>
                <p className="text-sm font-bold">{name} · <span dir="ltr">{email}</span></p>
                <p className="text-xs text-muted">منذ {formatDateAr(seller.approvedAt)}{seller.suspendedReason ? ` · سبب الإيقاف: ${seller.suspendedReason}` : ""}</p>
              </div>
              <div className="text-sm font-bold tabular-nums">
                <p>معلق {formatMoney(wallet?.pendingCents)} · متاح {formatMoney(wallet?.availableCents)}</p>
                <p>محجوز {formatMoney(wallet?.reservedCents)} · مسحوب {formatMoney(wallet?.withdrawnCents)}</p>
                <p>العمولة: {bpsToPercent(seller.commissionRateBps ?? defaultBps)} {seller.commissionRateBps == null ? "(افتراضي)" : "(خاصة)"}</p>
              </div>
              <div className="grid gap-2">
                <form action={setSellerCommissionAction} className="flex gap-2">
                  <input type="hidden" name="sellerId" value={seller.id} />
                  <input name="commission" inputMode="decimal" defaultValue={pct(seller.commissionRateBps)} className="field min-w-0 flex-1" placeholder="% فارغ = افتراضي" />
                  <SubmitButton className="btn btn-white btn-sm">حفظ العمولة</SubmitButton>
                </form>
                <form action={setSellerStatusAction} className="flex gap-2">
                  <input type="hidden" name="sellerId" value={seller.id} />
                  <input type="hidden" name="status" value={seller.status === "active" ? "suspended" : "active"} />
                  {seller.status === "active" ? <input name="reason" className="field min-w-0 flex-1" placeholder="سبب الإيقاف" /> : null}
                  <SubmitButton className={`btn btn-sm ${seller.status === "active" ? "btn-flame" : "btn-lime"}`} confirm={seller.status === "active" ? "إيقاف البائع وإخفاء متجره؟" : undefined}>{seller.status === "active" ? "إيقاف المتجر" : "إعادة التفعيل"}</SubmitButton>
                </form>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

async function ProductsTab() {
  const base = db
    .select({ product: products, store: { name: stores.name, slug: stores.slug }, category: productCategories.nameAr })
    .from(products)
    .innerJoin(stores, eq(stores.id, products.storeId))
    .leftJoin(productCategories, eq(productCategories.id, products.categoryId));
  const [pending, all, reviews] = await Promise.all([
    base.where(and(eq(products.status, "pending"), isNull(products.deletedAt))).orderBy(products.updatedAt),
    db
      .select({ product: products, store: { name: stores.name } })
      .from(products)
      .innerJoin(stores, eq(stores.id, products.storeId))
      .where(isNull(products.deletedAt))
      .orderBy(desc(products.updatedAt))
      .limit(150),
    db
      .select({ r: productReviews, product: products.title, name: users.name })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(users, eq(users.id, productReviews.userId))
      .orderBy(desc(productReviews.createdAt))
      .limit(30),
  ]);
  return (
    <div className="grid gap-8">
      <section>
        <h2 className="font-display text-3xl">بانتظار الموافقة ({pending.length})</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {pending.map(({ product: p, store, category }) => (
            <article key={p.id} className="card bg-white p-5">
              <div className="flex gap-3 overflow-x-auto">
                {p.images.map((src) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="size-24 rounded-xl border-2 border-ink object-cover" />
                  </a>
                ))}
              </div>
              <p className="mt-3 font-display text-2xl">{p.title}</p>
              <p className="text-sm font-bold">{store.name} · {p.occasion}{category ? ` · ${category}` : ""} · قالب {p.baseTemplate}</p>
              <p className="font-bold tabular-nums">{formatMoney(p.priceCents)}{p.salePriceCents != null ? ` → عرض ${formatMoney(p.salePriceCents)} (${formatDateAr(p.saleStartsAt)} – ${formatDateAr(p.saleEndsAt)})` : ""}</p>
              <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-ink-soft">{p.description}</p>
              {p.features.length ? <p className="mt-1 text-xs font-bold">{p.features.join(" · ")}</p> : null}
              {p.previewVideoUrl ? <a href={p.previewVideoUrl} target="_blank" rel="noreferrer" className="text-sm font-bold underline">فيديو المعاينة</a> : null}
              {p.designFiles.length ? <p className="text-xs font-bold text-muted">{p.designFiles.length} ملف تصميم</p> : null}
              <form action={reviewProductAction} className="mt-3 grid gap-2">
                <input type="hidden" name="id" value={p.id} />
                <input name="reason" className="field" placeholder="سبب الرفض (يظهر للبائع)" />
                <div className="flex gap-2">
                  <SubmitButton name="decision" value="approve" className="btn btn-lime btn-sm flex-1">موافقة ونشر</SubmitButton>
                  <SubmitButton name="decision" value="reject" className="btn btn-white btn-sm">رفض</SubmitButton>
                </div>
              </form>
            </article>
          ))}
          {!pending.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد منتجات بانتظار المراجعة.</p> : null}
        </div>
      </section>

      <section className="card overflow-x-auto bg-white">
        <h2 className="p-5 pb-2 font-display text-2xl">كل المنتجات</h2>
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-y-2 border-ink bg-paper"><tr className="[&>th]:p-3 [&>th]:text-start"><th>المنتج</th><th>المتجر</th><th>السعر الحالي</th><th>المبيعات</th><th>الحالة</th><th>إجراء</th></tr></thead>
          <tbody>
            {all.map(({ product: p, store }) => {
              const st = PRODUCT_STATUS_LABELS[p.status] ?? { label: p.status, tone: "bg-white" };
              return (
                <tr key={p.id} className="border-b border-ink/15 [&>td]:p-3">
                  <td className="font-bold">{p.status === "approved" ? <Link href={`/marketplace/${p.slug}`} target="_blank" className="hover:underline">{p.title}</Link> : p.title}</td>
                  <td>{store.name}</td>
                  <td className="tabular-nums">{formatMoney(effectivePriceCents(p))}</td>
                  <td>{p.salesCount}</td>
                  <td><StatusChip {...st} /></td>
                  <td>
                    {p.status === "approved" ? (
                      <form action={reviewProductAction} className="flex gap-1">
                        <input type="hidden" name="id" value={p.id} />
                        <input name="reason" className="field !py-1 text-xs" placeholder="سبب" />
                        <SubmitButton name="decision" value="pause" className="btn btn-white btn-sm">إيقاف</SubmitButton>
                      </form>
                    ) : p.status === "paused" || p.status === "rejected" ? (
                      <form action={reviewProductAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <SubmitButton name="decision" value="approve" className="btn btn-lime btn-sm">نشر</SubmitButton>
                      </form>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.5fr]">
        <form action={addCategoryAction} className="card grid content-start gap-3 bg-white p-5">
          <h2 className="font-display text-2xl">إضافة تصنيف</h2>
          <input name="nameAr" required className="field" placeholder="اسم التصنيف" />
          <div className="grid grid-cols-[1fr_80px] gap-2"><input name="slug" required dir="ltr" className="field" placeholder="slug" /><input name="icon" className="field" placeholder="🎁" /></div>
          <SubmitButton className="btn btn-ink btn-sm">إضافة</SubmitButton>
        </form>
        <section className="card bg-white p-5">
          <h2 className="font-display text-2xl">أحدث التقييمات</h2>
          <ul className="mt-3 grid gap-2">
            {reviews.map(({ r, product, name }) => (
              <li key={r.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink p-3 ${r.isVisible ? "bg-paper" : "bg-paper-2 opacity-70"}`}>
                <div className="min-w-0 text-sm"><p className="font-bold">{"★".repeat(r.rating)} · {name} · {product}</p>{r.comment ? <p className="text-ink-soft">{r.comment}</p> : null}</div>
                <form action={setReviewVisibilityAction}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn btn-white btn-sm">{r.isVisible ? "إخفاء" : "إظهار"}</SubmitButton></form>
              </li>
            ))}
            {!reviews.length ? <li className="font-bold text-muted">لا توجد تقييمات.</li> : null}
          </ul>
        </section>
      </div>
    </div>
  );
}

async function OrdersTab({ status }: { status: string }) {
  const valid = Object.keys(ORDER_STATUS_LABELS);
  const filter = valid.includes(status) ? status : "";
  const list = await db
    .select({ order: orders, buyer: users.name, email: users.email })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.userId))
    .where(filter ? eq(orders.status, filter as (typeof orders.$inferSelect)["status"]) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(150);
  const items = list.length
    ? await db
        .select({ item: orderItems, store: stores.name })
        .from(orderItems)
        .leftJoin(stores, eq(stores.id, orderItems.storeId))
        .where(inArray(orderItems.orderId, list.map((l) => l.order.id)))
    : [];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Link href="/owner/market?tab=orders" className={`chip ${!filter ? "bg-lime" : "bg-white"}`}>الكل</Link>
        {valid.map((s) => <Link key={s} href={`/owner/market?tab=orders&status=${s}`} className={`chip ${filter === s ? "bg-lime" : "bg-white"}`}>{ORDER_STATUS_LABELS[s].label}</Link>)}
      </div>
      <p className="card bg-paper-2 p-3 text-sm font-bold">رفع المشتري للإيصال لا يُعتبر تأكيداً. أكّد الدفع فقط بعد التحقق من وصول المبلغ فعلياً لحساب المنصة.</p>
      {list.map(({ order: o, buyer, email }) => {
        const st = ORDER_STATUS_LABELS[o.status] ?? { label: o.status, tone: "bg-white" };
        const its = items.filter((i) => i.item.orderId === o.id);
        return (
          <article key={o.id} className="card grid gap-3 bg-white p-4 lg:grid-cols-[1.3fr_1fr_1.2fr]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><p dir="ltr" className="font-display text-xl">{o.orderNumber}</p><StatusChip {...st} /></div>
              <p className="text-sm font-bold">{buyer} · <span dir="ltr">{email}</span></p>
              <p className="text-xs text-muted">{formatDateAr(o.createdAt)}</p>
              {its.map(({ item, store }) => (
                <p key={item.id} className="mt-1 text-sm">• {item.title} <span className="text-muted">({store ?? "—"})</span> — عمولة {formatMoney(item.platformFeeCents)} / بائع {formatMoney(item.sellerNetCents)}</p>
              ))}
            </div>
            <div className="text-sm font-bold">
              <p className="font-display text-2xl tabular-nums">{formatMoney(o.totalCents)}</p>
              {o.discountCents ? <p className="text-flame">خصم {o.couponCode}: {formatMoney(o.discountCents)}</p> : null}
              {o.paymentReference ? <p>الدفع: {o.paymentProvider} · <span dir="ltr">{o.paymentReference}</span></p> : <p className="text-muted">لم يرسل بيانات الدفع</p>}
              {o.paymentProofUrl && (o.paymentProofUrl.startsWith("/api/media/") || o.paymentProofUrl.startsWith("https://")) ? <a href={o.paymentProofUrl} target="_blank" rel="noreferrer" className="underline">عرض الإيصال</a> : null}
              {o.buyerNote ? <p className="text-xs text-ink-soft">ملاحظة: {o.buyerNote}</p> : null}
              {o.adminNote ? <p className="text-xs text-ink-soft">إدارة: {o.adminNote}</p> : null}
            </div>
            <div className="grid content-start gap-2">
              {o.status === "pending" || o.status === "under_review" ? (
                <form action={confirmPaymentAction} className="grid gap-2">
                  <input type="hidden" name="orderId" value={o.id} />
                  <input name="note" className="field" placeholder="ملاحظة (اختياري)" />
                  <div className="flex gap-2">
                    <SubmitButton className="btn btn-lime btn-sm flex-1" confirm="هل تحققت من استلام المبلغ فعلياً؟">تأكيد استلام المبلغ</SubmitButton>
                    <SubmitButton className="btn btn-white btn-sm" confirm="رفض الدفع؟" formAction={rejectPaymentAction}>رفض</SubmitButton>
                  </div>
                </form>
              ) : null}
              {o.status === "paid" || o.status === "completed" ? (
                <form action={refundOrderAction} className="flex gap-2">
                  <input type="hidden" name="orderId" value={o.id} />
                  <input name="note" className="field min-w-0 flex-1" placeholder="سبب الاسترداد" />
                  <SubmitButton className="btn btn-white btn-sm" confirm="استرداد الطلب وعكس أرباح البائع؟">استرداد</SubmitButton>
                </form>
              ) : null}
            </div>
          </article>
        );
      })}
      {!list.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد طلبات.</p> : null}
    </div>
  );
}

async function CustomersTab() {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
      orders: sql<number>`count(${orders.id})::int`,
      paid: sql<number>`count(${orders.id}) FILTER (WHERE ${orders.status} IN ('paid','completed'))::int`,
      spent: sql<number>`coalesce(sum(${orders.totalCents}) FILTER (WHERE ${orders.status} IN ('paid','completed')),0)::int`,
      last: sql<Date>`max(${orders.createdAt})`,
    })
    .from(users)
    .innerJoin(orders, eq(orders.userId, users.id))
    .groupBy(users.id)
    .orderBy(desc(sql`max(${orders.createdAt})`))
    .limit(200);
  return (
    <section className="card overflow-x-auto bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-2">
        <h2 className="font-display text-2xl">العملاء المشترون</h2>
        <Link href="/owner" className="text-sm font-bold underline">تفعيل/تعطيل الحسابات من لوحة المستخدمين</Link>
      </div>
      <table className="w-full min-w-[640px] text-sm">
        <thead className="border-y-2 border-ink bg-paper"><tr className="[&>th]:p-3 [&>th]:text-start"><th>العميل</th><th>الطلبات</th><th>المدفوعة</th><th>إجمالي الإنفاق</th><th>آخر طلب</th><th>الحساب</th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-b border-ink/15 [&>td]:p-3">
              <td><p className="font-bold">{c.name}</p><p dir="ltr" className="text-start text-xs text-muted">{c.email}</p></td>
              <td>{c.orders}</td><td>{c.paid}</td><td className="font-bold tabular-nums">{formatMoney(c.spent)}</td>
              <td className="text-xs">{formatDateAr(c.last ? new Date(c.last) : null)}</td>
              <td>{c.isActive ? <span className="chip bg-mint">نشط</span> : <span className="chip bg-rose">معطل</span>}</td>
            </tr>
          ))}
          {!rows.length ? <tr><td colSpan={6} className="p-5 font-bold text-muted">لا يوجد عملاء بعد.</td></tr> : null}
        </tbody>
      </table>
    </section>
  );
}

async function FinanceTab() {
  const [requests, sellerList, ledger] = await Promise.all([
    db
      .select({ w: withdrawalRequests, store: stores.name, wallet: sellerWallets })
      .from(withdrawalRequests)
      .innerJoin(stores, eq(stores.sellerId, withdrawalRequests.sellerId))
      .leftJoin(sellerWallets, eq(sellerWallets.sellerId, withdrawalRequests.sellerId))
      .orderBy(desc(withdrawalRequests.createdAt))
      .limit(100),
    db.select({ id: sellers.id, store: stores.name }).from(sellers).innerJoin(stores, eq(stores.sellerId, sellers.id)).orderBy(stores.name),
    db
      .select({ t: sellerWalletTransactions, store: stores.name })
      .from(sellerWalletTransactions)
      .innerJoin(stores, eq(stores.sellerId, sellerWalletTransactions.sellerId))
      .orderBy(desc(sellerWalletTransactions.createdAt))
      .limit(60),
  ]);
  const open = requests.filter((r) => r.w.status === "pending" || r.w.status === "approved");
  const closed = requests.filter((r) => r.w.status === "paid" || r.w.status === "rejected");
  return (
    <div className="grid gap-8">
      <section>
        <h2 className="font-display text-3xl">طلبات السحب المفتوحة ({open.length})</h2>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {open.map(({ w, store }) => {
            const st = WITHDRAWAL_STATUS_LABELS[w.status];
            return (
              <article key={w.id} className="card bg-white p-5">
                <div className="flex items-center justify-between gap-2"><p className="font-display text-2xl">{store}</p><StatusChip {...st} /></div>
                <p className="font-display text-3xl tabular-nums">{formatMoney(w.amountCents)}</p>
                <p className="text-sm font-bold">{w.method} · {w.details}</p>
                <p className="text-xs text-muted">{formatDateAr(w.createdAt)}</p>
                <form action={withdrawalDecisionAction} className="mt-3 grid gap-2">
                  <input type="hidden" name="id" value={w.id} />
                  <input name="transferReference" className="field" placeholder="مرجع التحويل الفعلي (مطلوب لتأكيد الدفع)" dir="ltr" />
                  <input name="note" className="field" placeholder="ملاحظة" />
                  <div className="flex flex-wrap gap-2">
                    {w.status === "pending" ? <SubmitButton name="decision" value="approve" className="btn btn-white btn-sm">موافقة</SubmitButton> : null}
                    <SubmitButton name="decision" value="paid" className="btn btn-lime btn-sm" confirm="هل تم تحويل المبلغ فعلياً للبائع؟">تم التحويل</SubmitButton>
                    <SubmitButton name="decision" value="reject" className="btn btn-white btn-sm" confirm="رفض وإرجاع المبلغ لرصيد البائع؟">رفض</SubmitButton>
                  </div>
                </form>
              </article>
            );
          })}
          {!open.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد طلبات سحب مفتوحة.</p> : null}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={manualAdjustmentAction} className="card grid content-start gap-3 bg-white p-5">
          <h2 className="font-display text-2xl">تسوية مالية يدوية</h2>
          <p className="text-sm font-bold text-ink-soft">مبلغ موجب = إضافة للرصيد المتاح، سالب = خصم. تُسجّل في سجل المحفظة مع السبب.</p>
          <select name="sellerId" required className="field" defaultValue="">
            <option value="" disabled>اختر البائع</option>
            {sellerList.map((s) => <option key={s.id} value={s.id}>{s.store}</option>)}
          </select>
          <input name="amount" required dir="ltr" className="field" placeholder="50 أو -50" />
          <input name="note" required minLength={3} className="field" placeholder="سبب التسوية" />
          <SubmitButton className="btn btn-ink" confirm="تسجيل التسوية؟">تسجيل التسوية</SubmitButton>
        </form>
        <div className="card grid content-start gap-3 bg-white p-5">
          <h2 className="font-display text-2xl">تحرير الأرباح المعلقة</h2>
          <p className="text-sm font-bold text-ink-soft">تتحول الأرباح تلقائياً إلى «متاحة» بعد انتهاء فترة الضمان. يمكنك تشغيلها الآن أو تحرير كل المعلق فوراً.</p>
          <form action={releaseEarningsAction}><SubmitButton className="btn btn-white w-full">تحرير الأرباح المستحقة</SubmitButton></form>
          <form action={releaseEarningsAction}><input type="hidden" name="force" value="1" /><SubmitButton className="btn btn-flame w-full" confirm="تحرير كل الأرباح المعلقة قبل انتهاء الضمان؟">تحرير كل المعلق فوراً</SubmitButton></form>
        </div>
      </div>

      <section className="card overflow-x-auto bg-white">
        <h2 className="p-5 pb-2 font-display text-2xl">السجل المالي العام</h2>
        <table className="w-full min-w-[700px] text-sm">
          <thead className="border-y-2 border-ink bg-paper"><tr className="[&>th]:p-3 [&>th]:text-start"><th>التاريخ</th><th>المتجر</th><th>النوع</th><th>الرصيد</th><th>المبلغ</th><th>بعد</th><th>مرجع</th></tr></thead>
          <tbody>
            {ledger.map(({ t, store }) => (
              <tr key={t.id} className="border-b border-ink/15 [&>td]:p-3">
                <td className="text-xs">{formatDateAr(t.createdAt)}</td><td className="font-bold">{store}</td><td>{t.type}</td><td>{t.bucket}</td>
                <td dir="ltr" className={`text-start font-bold tabular-nums ${t.amountCents < 0 ? "text-flame" : ""}`}>{(t.amountCents / 100).toFixed(2)}</td>
                <td className="tabular-nums">{(t.balanceAfterCents / 100).toFixed(2)}</td>
                <td className="text-xs">{t.note || t.referenceId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {closed.length ? (
        <section className="card bg-white p-5">
          <h2 className="font-display text-2xl">سحوبات منتهية</h2>
          <ul className="mt-3 grid gap-2 text-sm font-bold">
            {closed.map(({ w, store }) => <li key={w.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-paper p-2"><span>{store} · {formatMoney(w.amountCents)}</span><span>{WITHDRAWAL_STATUS_LABELS[w.status].label} {w.transferReference ? `· ${w.transferReference}` : ""} · {formatDateAr(w.paidAt ?? w.reviewedAt)}</span></li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

async function CouponsTab() {
  const [list, sellerList, productList] = await Promise.all([
    db.select({ c: coupons, store: stores.name }).from(coupons).leftJoin(stores, eq(stores.sellerId, coupons.sellerId)).orderBy(desc(coupons.createdAt)),
    db.select({ id: sellers.id, store: stores.name }).from(sellers).innerJoin(stores, eq(stores.sellerId, sellers.id)).orderBy(stores.name),
    db.select({ id: products.id, title: products.title, store: stores.name }).from(products).innerJoin(stores, eq(stores.id, products.storeId)).where(and(eq(products.status, "approved"), isNull(products.deletedAt))).limit(300),
  ]);
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
      <form action={saveCouponAction} className="card grid content-start gap-3 bg-white p-5">
        <h2 className="font-display text-2xl">كوبون جديد</h2>
        <p className="text-xs font-bold text-muted">كوبون المنصة: الخصم تتحمله المنصة ويحصل البائع على ربحه كاملاً. كوبون البائع: الخصم يُخصم من مبيعات البائع.</p>
        <div><label className="label">الكود</label><input name="code" required dir="ltr" className="field uppercase" placeholder="FARHA15" /></div>
        <div><label className="label">النطاق</label><select name="sellerId" className="field" defaultValue=""><option value="">عام للمنصة (كل المتاجر)</option>{sellerList.map((s) => <option key={s.id} value={s.id}>خاص بمتجر: {s.store}</option>)}</select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">النوع</label><select name="discountType" className="field"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت</option></select></div>
          <div><label className="label">القيمة</label><input name="value" required inputMode="decimal" className="field" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">حد أدنى للشراء</label><input name="minOrder" inputMode="decimal" className="field" placeholder="0" /></div>
          <div><label className="label">أقصى خصم</label><input name="maxDiscount" inputMode="decimal" className="field" placeholder="اختياري" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">يبدأ</label><input name="startsAt" type="datetime-local" className="field" /></div>
          <div><label className="label">ينتهي</label><input name="expiresAt" type="datetime-local" className="field" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">عدد الاستخدامات</label><input name="maxUses" inputMode="numeric" className="field" placeholder="غير محدود" /></div>
          <div><label className="label">لكل عميل</label><input name="maxUsesPerUser" inputMode="numeric" defaultValue="1" className="field" /></div>
        </div>
        {productList.length ? (
          <fieldset>
            <legend className="label">المنتجات المشمولة (فارغ = الكل)</legend>
            <div className="grid max-h-48 gap-1 overflow-y-auto rounded-2xl border-2 border-ink p-3">
              {productList.map((p) => <label key={p.id} className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="productIds" value={p.id} /> {p.title} <span className="text-xs text-muted">({p.store})</span></label>)}
            </div>
          </fieldset>
        ) : null}
        <SubmitButton className="btn btn-flame">إنشاء الكوبون</SubmitButton>
      </form>
      <section className="grid content-start gap-3">
        {list.map(({ c, store }) => (
          <article key={c.id} className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${c.isActive ? "bg-white" : "bg-paper-2"}`}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><p dir="ltr" className="font-display text-2xl">{c.code}</p><span className={`chip ${c.scope === "platform" ? "bg-lilac" : "bg-peach"}`}>{c.scope === "platform" ? "منصة" : store ?? "بائع"}</span></div>
              <p className="font-bold">{c.discountType === "percent" ? `${c.value}%` : formatMoney(c.value)}{c.maxDiscountCents ? ` (حد ${formatMoney(c.maxDiscountCents)})` : ""}{c.minOrderCents ? ` · حد أدنى ${formatMoney(c.minOrderCents)}` : ""}</p>
              <p className="text-xs text-muted">استُخدم {c.usedCount}{c.maxUses ? ` / ${c.maxUses}` : ""} · لكل عميل {c.maxUsesPerUser} · ينتهي {formatDateAr(c.expiresAt)} · {c.productIds.length ? `${c.productIds.length} منتج` : "كل المنتجات"}</p>
            </div>
            <form action={toggleCouponAction}><input type="hidden" name="id" value={c.id} /><SubmitButton className={`btn btn-sm ${c.isActive ? "btn-white" : "btn-lime"}`}>{c.isActive ? "إيقاف" : "تفعيل"}</SubmitButton></form>
          </article>
        ))}
        {!list.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد كوبونات.</p> : null}
      </section>
    </div>
  );
}
