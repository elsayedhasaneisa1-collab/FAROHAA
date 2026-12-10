import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, users } from "@/db/schema";
import { EmptyState, PageTitle, StatusChip } from "@/components/market/ui";
import { bpsToPercent, formatDateAr, formatMoney, getCurrentSeller, ORDER_STATUS_LABELS } from "@/lib/marketplace";

export const dynamic = "force-dynamic";

export default async function SellerOrders() {
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  // Only order items that belong to THIS seller are ever selected.
  const rows = await db
    .select({ item: orderItems, order: { number: orders.orderNumber, status: orders.status, createdAt: orders.createdAt, paidAt: orders.paidAt, coupon: orders.couponCode }, buyer: users.name })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(users, eq(users.id, orders.userId))
    .where(eq(orderItems.sellerId, ctx.seller.id))
    .orderBy(desc(orders.createdAt))
    .limit(200);

  return (
    <div className="page-enter">
      <PageTitle kicker="الطلبات" title="طلبات متجرك" />
      {rows.length ? (
        <div className="card overflow-x-auto bg-white">
          <table className="w-full min-w-[820px] text-start text-sm">
            <thead className="border-b-2 border-ink bg-paper">
              <tr className="[&>th]:p-3 [&>th]:text-start [&>th]:font-bold">
                <th>الطلب</th><th>المنتج</th><th>المشتري</th><th>الحالة</th><th>المدفوع</th><th>العمولة</th><th>صافي ربحك</th><th>التسليم</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, order, buyer }) => {
                const st = ORDER_STATUS_LABELS[order.status] ?? { label: order.status, tone: "bg-white" };
                return (
                  <tr key={item.id} className="border-b border-ink/15 [&>td]:p-3">
                    <td><p dir="ltr" className="text-start font-bold">{order.number}</p><p className="text-xs text-muted">{formatDateAr(order.createdAt)}</p></td>
                    <td className="font-bold">{item.title}{order.coupon ? <span className="block text-xs text-flame">كوبون {order.coupon}</span> : null}</td>
                    <td>{buyer.split(" ")[0]}</td>
                    <td><StatusChip {...st} /></td>
                    <td className="tabular-nums">{formatMoney(item.paidCents)}</td>
                    <td className="tabular-nums">{formatMoney(item.platformFeeCents)} <span className="text-xs text-muted">({bpsToPercent(item.commissionRateBps)})</span></td>
                    <td className="font-bold tabular-nums">{formatMoney(item.sellerNetCents)}</td>
                    <td>{item.fulfillmentStatus === "delivered" ? <span className="chip bg-mint">تم التخصيص</span> : <span className="chip bg-paper-2">بانتظار</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="لا توجد طلبات بعد" hint="الطلبات المدفوعة فقط تُضاف لأرباحك بعد تأكيد الإدارة لاستلام المبلغ." />
      )}
    </div>
  );
}
