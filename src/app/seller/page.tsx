import Link from "next/link";
import { ArrowLeft, Package, Plus, ShoppingCart, Star, TrendingUp, Wallet } from "lucide-react";
import { getSellerContext } from "@/lib/marketplace/access";
import { getSellerOrders, getSellerProducts, getSellerTransactions, getSellerWallet } from "@/lib/marketplace/queries";
import { PageHeader, StatCardLite } from "@/components/marketplace/seller-ui";
import { Pill, orderStatusTone } from "@/components/marketplace/ui";
import { formatDateTime, formatEgp, ORDER_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function SellerOverviewPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const { seller, store } = ctx;

  const [products, orders, wallet, transactions] = await Promise.all([
    getSellerProducts(seller.id),
    getSellerOrders(seller.id),
    getSellerWallet(seller.id),
    getSellerTransactions(seller.id, 6),
  ]);

  const paidOrders = orders.filter((o) => o.order.status === "paid");
  const pendingOrders = orders.filter((o) => o.order.status === "pending");
  const available = wallet?.availableCents ?? 0;
  const pending = wallet?.pendingCents ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-7">
      <PageHeader
        eyebrow={`مرحباً بعودتك، ${seller.displayName}`}
        title="نظرة عامة على متجرك"
        description={`هذه مؤشرات أداء متجر “${store.name}” وأرباحه. كل الأرقام تُحسب من بيانات حقيقية على الخادم.`}
        actions={
          <>
            <Link href="/seller/products/new" className="btn btn-flame"><Plus className="size-4" /> منتج جديد</Link>
            <Link href="/seller/orders" className="btn btn-white"><ShoppingCart className="size-4" /> الطلبات</Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCardLite icon={TrendingUp} label="إجمالي المبيعات (GMV)" value={formatEgp(seller.totalSalesCents)} hint={`${seller.totalOrders} طلب مدفوع`} tone="bg-flame" />
        <StatCardLite icon={Wallet} label="رصيد متاح للسحب" value={formatEgp(available)} hint={`معلق: ${formatEgp(pending)}`} tone="bg-lime" />
        <StatCardLite icon={Package} label="المنتجات" value={String(products.length)} hint={`${products.filter((p) => p.product.status === "approved").length} منشور ومعتمد`} tone="bg-lilac" />
        <StatCardLite icon={Star} label="تقييم المتجر" value={(seller.ratingAvg / 100).toFixed(1)} hint={`${seller.reviewsCount} تقييم موثّق`} tone="bg-sky" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {/* Recent orders */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b-2 border-ink bg-paper px-5 py-4">
            <h2 className="font-display text-2xl">أحدث الطلبات</h2>
            <Link href="/seller/orders" className="inline-flex items-center gap-1 text-sm font-black text-flame hover:underline">
              كل الطلبات <ArrowLeft className="size-4" />
            </Link>
          </div>
          {orders.length === 0 ? (
            <div className="p-8 text-center text-sm font-bold text-ink-soft">
              لا توجد طلبات بعد. ابدأ بإضافة منتج وشارك رابط متجرك.
              <div className="mt-4"><Link href="/seller/products/new" className="btn btn-ink btn-sm">أضف أول منتج</Link></div>
            </div>
          ) : (
            <ul className="divide-y-2 divide-ink/10">
              {orders.slice(0, 6).map(({ order, items }) => (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black" dir="ltr">{order.orderNumber}</p>
                    <p className="truncate text-xs font-bold text-ink-soft">
                      {order.buyerName || "عميل"} · {items[0]?.title ?? "منتج"} · {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill tone={orderStatusTone(order.status)}>{ORDER_STATUS_LABEL[order.status] ?? order.status}</Pill>
                    <span className="font-display text-xl tabular-nums">{formatEgp(order.totalCents)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pendingOrders.length > 0 ? (
            <p className="border-t-2 border-dashed border-ink/15 bg-peach/40 px-5 py-3 text-xs font-bold">
              لديك {pendingOrders.length} طلب بانتظار تأكيد المالك للدفع — لن تُحرَّر الأرباح إلا بعد التأكيد والتسليم.
            </p>
          ) : null}
          {paidOrders.length > 0 ? null : null}
        </section>

        {/* Wallet summary */}
        <section className="flex flex-col gap-4">
          <div className="card bg-ink !text-paper p-6">
            <p className="text-sm font-bold text-paper/70">محفظة الأرباح</p>
            <p className="mt-2 font-display text-5xl leading-none tabular-nums">{formatEgp(available)}</p>
            <p className="mt-2 text-xs font-bold text-paper/70">متاح للسحب · أرباح معلقة {formatEgp(pending)} · تم سحب {formatEgp(wallet?.withdrawnCents ?? 0)}</p>
            <Link href="/seller/wallet" className="btn btn-lime mt-5 w-full">إدارة الأرباح والسحب</Link>
          </div>
          <div className="card p-5">
            <h3 className="mb-3 font-display text-2xl">آخر الحركات المالية</h3>
            {transactions.length === 0 ? (
              <p className="text-xs font-bold text-muted">ستظهر هنا عمولات المبيعات وحركات السحب فور حدوثها.</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {transactions.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{tx.note || tx.type}</p>
                      <p className="text-[11px] font-semibold text-muted">{formatDateTime(tx.createdAt)}</p>
                    </div>
                    <span className={`shrink-0 font-black tabular-nums ${tx.direction === "credit" ? "text-ink" : "text-flame"}`}>
                      {tx.direction === "credit" ? "+" : "-"}{formatEgp(tx.amountCents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
