import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ChevronLeft, Package, ShoppingBag } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { EmptyState, Pill, orderStatusTone } from "@/components/marketplace/ui";
import { getCurrentUser } from "@/lib/auth";
import { getMarketplaceOrdersForUser } from "@/lib/marketplace/queries";
import { formatDateTime, formatEgp, ORDER_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "مشترياتي وطلباتي | فرحة ديجيتال", robots: { index: false, follow: false } };

export default async function PurchasesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/purchases");

  const orders = await getMarketplaceOrdersForUser(user.id);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-5">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="chip bg-lilac mb-3"><ShoppingBag className="size-4" /> حسابي</span>
            <h1 className="font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-[1.05]">مشترياتي وطلباتي</h1>
            <p className="mt-2 text-sm font-bold text-ink-soft">كل طلبات السوق وحالة الدفع والتسليم والتقييمات في مكان واحد.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/marketplace" className="btn btn-flame btn-sm"><Package className="size-4" /> متابعة التسوق</Link>
            <Link href="/dashboard/gifts" className="btn btn-white btn-sm">هداياي المجانية</Link>
          </div>
        </div>

        {orders.length === 0 ? (
          <EmptyState
            icon="🛒"
            title="لسه ما اشتريتش من السوق"
            hint="تصفّح الهدايا الرقمية من البائعين، اختر اللي يعجبك وخصّصه، وابدأ أول طلب حقيقي مع متابعة كاملة للحالة."
            action={<Link href="/marketplace" className="btn btn-ink btn-lg">استكشف الهدايا <ArrowLeft className="size-4" /></Link>}
          />
        ) : (
          <div className="flex flex-col gap-4">
            {orders.map(({ order, items }) => (
              <Link
                key={order.id}
                href={`/account/orders/${order.id}`}
                className="card tilt block p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-dashed border-ink/15 pb-4">
                  <div className="min-w-0">
                    <p className="font-display text-2xl leading-tight" dir="ltr">{order.orderNumber}</p>
                    <p className="mt-1 text-xs font-bold text-muted">{formatDateTime(order.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill tone={orderStatusTone(order.status)}>{ORDER_STATUS_LABEL[order.status] ?? order.status}</Pill>
                    <ChevronLeft className="size-5 text-muted" />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    {items.map((item) => (
                      <div key={item.id} className="flex min-w-0 items-center gap-3">
                        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-ink bg-paper text-xl">
                          {item.productId ? "🎁" : "✨"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black">{item.title}</p>
                          <p className="truncate text-xs font-bold text-ink-soft">
                            {String(item.customization?.recipientName ?? "") ? `إلى: ${String(item.customization.recipientName)}` : "منتج رقمي مخصص"}
                            {item.deliveryStatus === "delivered" ? " · تم التسليم" : order.status === "paid" ? " · قيد التجهيز" : ""}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-end">
                    <p className="text-xs font-bold text-muted">الإجمالي</p>
                    <p className="font-display text-3xl tabular-nums">{formatEgp(order.totalCents)}</p>
                    {order.couponCode ? <p className="text-[11px] font-black text-flame">كوبون: {order.couponCode}</p> : null}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
