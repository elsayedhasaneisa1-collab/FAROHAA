import { ShoppingCart } from "lucide-react";
import { getSellerContext } from "@/lib/marketplace/access";
import { getSellerOrders } from "@/lib/marketplace/queries";
import { PageHeader } from "@/components/marketplace/seller-ui";
import { EmptyState, Pill, orderStatusTone } from "@/components/marketplace/ui";
import { DeliverControl } from "@/components/marketplace/seller-controls";
import { DELIVERY_STATUS_LABEL, formatDateTime, formatEgp, ORDER_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function SellerOrdersPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const orders = await getSellerOrders(ctx.seller.id);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader eyebrow="المبيعات والطلبات" title="طلبات المتجر" description="تابع طلبات عملائك، وسلّم المنتجات الرقمية بعد تأكيد المالك للدفع. تسليم العنصر يحرّر أرباحه المعلقة إلى رصيدك المتاح." />

      {orders.length === 0 ? (
        <EmptyState icon={<ShoppingCart className="size-10" />} title="لا توجد طلبات واردة بعد" hint="عندما يشتري عميل منتجاً من متجرك سيظهر طلبه هنا مع بيانات التخصيص وحالة الدفع." />
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map(({ order, items }) => (
            <article key={order.id} className="card overflow-hidden !rounded-[1.5rem]">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink bg-paper px-5 py-4">
                <div className="min-w-0">
                  <p className="font-display text-2xl" dir="ltr">{order.orderNumber}</p>
                    <p className="mt-0.5 text-xs font-bold text-ink-soft">
                    {order.buyerName || "عميل"} · {order.buyerPhone ? <span dir="ltr">{order.buyerPhone}</span> : "بدون هاتف"} · {formatDateTime(order.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={orderStatusTone(order.status)}>{ORDER_STATUS_LABEL[order.status] ?? order.status}</Pill>
                  <span className="font-display text-2xl tabular-nums">{formatEgp(order.totalCents)}</span>
                </div>
              </header>

              <div className="flex flex-col gap-4 p-5">
                {order.paymentProofUrl ? (
                  <a href={order.paymentProofUrl} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-2 text-xs font-black text-flame hover:underline">
                    🧾 عرض إيصال دفع العميل
                  </a>
                ) : (
                  <p className="text-xs font-bold text-muted">لم يرفع العميل إيصال دفع بعد.</p>
                )}

                {items.map((item) => {
                  const customization = (item.customization ?? {}) as Record<string, string>;
                  return (
                    <div key={item.id} className="rounded-2xl border-2 border-ink/15 bg-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-black">{item.title}</p>
                          <p className="text-xs font-bold text-ink-soft">
                            {formatEgp(item.unitPriceCents)} × {item.quantity} · ربحك المتوقع {formatEgp(item.sellerEarningsCents || item.totalCents)}
                          </p>
                          <Pill tone={item.deliveryStatus === "delivered" ? "green" : "gray"} className="mt-1.5">
                            {DELIVERY_STATUS_LABEL[item.deliveryStatus] ?? item.deliveryStatus}
                          </Pill>
                        </div>
                        {order.status === "paid" ? (
                          <DeliverControl itemId={item.id} delivered={item.deliveryStatus === "delivered"} />
                        ) : (
                          <span className="chip bg-peach">الدفع غير مؤكد من المالك</span>
                        )}
                      </div>
                      {customization && Object.keys(customization).length > 0 ? (
                        <div className="mt-3 grid gap-1 rounded-xl bg-paper p-3 text-xs font-semibold leading-6">
                          {customization.recipientName ? <p>🎁 إلى: {customization.recipientName}</p> : null}
                          {customization.senderName ? <p>💌 من: {customization.senderName}</p> : null}
                          {customization.message ? <p className="whitespace-pre-line">📝 {customization.message}</p> : null}
                          {customization.buyerNote ? <p>📌 {customization.buyerNote}</p> : null}
                        </div>
                      ) : null}
                      {item.deliveryNote ? <p className="mt-2 whitespace-pre-line rounded-xl bg-mint/60 p-3 text-xs font-bold leading-6">التسليم: {item.deliveryNote}</p> : null}
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
