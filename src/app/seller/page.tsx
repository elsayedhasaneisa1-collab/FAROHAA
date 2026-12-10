import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db } from "@/db";
import { orderItems, orders, productReviews, products, sellerWallets, users } from "@/db/schema";
import { Flash, PageTitle, Stars, StatusChip } from "@/components/market/ui";
import { StatCard } from "@/components/ui";
import { releaseMaturedEarnings } from "@/lib/finance";
import { bpsToPercent, formatDateAr, formatMoney, getCurrentSeller, getMarketSettings, ORDER_STATUS_LABELS } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SellerHome({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  const sellerId = ctx.seller.id;
  await releaseMaturedEarnings(sellerId);

  const paidStatuses = ["paid", "completed"] as const;
  const [[sales], [wallet], productStats, recent, reviews, settings] = await Promise.all([
    db
      .select({
        count: sql<number>`count(*)::int`,
        gross: sql<number>`coalesce(sum(${orderItems.paidCents}), 0)::int`,
        fees: sql<number>`coalesce(sum(${orderItems.platformFeeCents}), 0)::int`,
        net: sql<number>`coalesce(sum(${orderItems.sellerNetCents}), 0)::int`,
        month: sql<number>`coalesce(sum(${orderItems.sellerNetCents}) FILTER (WHERE ${orders.paidAt} >= date_trunc('month', now())), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orderItems.sellerId, sellerId), inArray(orders.status, [...paidStatuses]))),
    db.select().from(sellerWallets).where(eq(sellerWallets.sellerId, sellerId)),
    db
      .select({ status: products.status, n: sql<number>`count(*)::int` })
      .from(products)
      .where(and(eq(products.sellerId, sellerId), isNull(products.deletedAt)))
      .groupBy(products.status),
    db
      .select({ id: orderItems.id, title: orderItems.title, net: orderItems.sellerNetCents, paid: orderItems.paidCents, status: orders.status, number: orders.orderNumber, createdAt: orders.createdAt })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(eq(orderItems.sellerId, sellerId))
      .orderBy(desc(orders.createdAt))
      .limit(8),
    db
      .select({ id: productReviews.id, rating: productReviews.rating, comment: productReviews.comment, createdAt: productReviews.createdAt, product: products.title, name: users.name })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(users, eq(users.id, productReviews.userId))
      .where(eq(productReviews.sellerId, sellerId))
      .orderBy(desc(productReviews.createdAt))
      .limit(10),
    getMarketSettings(),
  ]);
  const count = (s: string) => productStats.find((p) => p.status === s)?.n ?? 0;
  const rate = ctx.seller.commissionRateBps ?? settings.defaultCommissionBps;

  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker={`أهلاً ${ctx.user.name}`} title="لوحة البائع">
        <Link href="/seller/products/new" className="btn btn-flame"><Plus className="size-4" /> هدية جديدة</Link>
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="عدد المبيعات" value={String(sales?.count ?? 0)} hint="طلبات مدفوعة مؤكدة" tone="bg-lilac" />
        <StatCard label="إجمالي المبيعات" value={formatMoney(sales?.gross)} hint={`عمولة المنصة ${formatMoney(sales?.fees)}`} tone="bg-peach" />
        <StatCard label="صافي أرباحك" value={formatMoney(sales?.net)} hint={`هذا الشهر ${formatMoney(sales?.month)}`} tone="bg-mint" />
        <StatCard label="عمولتك الحالية" value={bpsToPercent(rate)} hint={ctx.seller.commissionRateBps == null ? "النسبة الافتراضية للمنصة" : "نسبة خاصة بمتجرك"} tone="bg-sky" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <StatCard label="أرباح معلقة" value={formatMoney(wallet?.pendingCents)} hint={`تتاح بعد ${settings.earningsHoldDays} يوم من تأكيد الدفع`} />
        <StatCard label="رصيد متاح للسحب" value={formatMoney(wallet?.availableCents)} tone="bg-lime" />
        <StatCard label="تم سحبه" value={formatMoney(wallet?.withdrawnCents)} hint={wallet?.reservedCents ? `قيد السحب ${formatMoney(wallet.reservedCents)}` : undefined} />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <section className="card bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="font-display text-2xl">أحدث الطلبات</h2><Link href="/seller/orders" className="text-sm font-bold underline">الكل</Link></div>
          {recent.length ? (
            <ul className="mt-3 divide-y-2 divide-dashed divide-ink/20">
              {recent.map((r) => {
                const st = ORDER_STATUS_LABELS[r.status] ?? { label: r.status, tone: "bg-white" };
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0"><p className="truncate font-bold">{r.title}</p><p dir="ltr" className="text-start text-xs text-muted">{r.number} · {formatDateAr(r.createdAt)}</p></div>
                    <div className="flex items-center gap-2"><StatusChip {...st} /><span className="font-bold tabular-nums">{formatMoney(r.net)}</span></div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-3 font-bold text-muted">لا توجد طلبات بعد.</p>}
        </section>
        <section className="grid content-start gap-6">
          <div className="card bg-white p-5">
            <h2 className="font-display text-2xl">المنتجات</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="chip bg-mint">منشور {count("approved")}</span>
              <span className="chip bg-peach">بانتظار الموافقة {count("pending")}</span>
              <span className="chip bg-rose">مرفوض {count("rejected")}</span>
              <span className="chip bg-lilac">موقوف {count("paused")}</span>
              <span className="chip bg-paper-2">مسودة {count("draft")}</span>
            </div>
          </div>
          <div className="card bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-2xl">تقييمات العملاء</h2><Stars avgX100={ctx.store.ratingAvg} count={ctx.store.ratingCount} /></div>
            {reviews.length ? (
              <ul className="mt-3 grid gap-3">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-2xl border-2 border-ink bg-paper p-3">
                    <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold">{r.name} · {r.product}</p><Stars avgX100={r.rating * 100} count={0} /></div>
                    {r.comment ? <p className="mt-1 text-sm leading-6 text-ink-soft">{r.comment}</p> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 font-bold text-muted">لا توجد تقييمات بعد.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
