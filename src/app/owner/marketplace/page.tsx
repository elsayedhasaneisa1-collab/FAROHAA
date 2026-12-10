import Link from "next/link";
import {
  Banknote,
  Clock,
  Coins,
  Package,
  ReceiptText,
  Store,
  TicketPercent,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  getAdminMarketplaceOrders,
  getAdminMarketplaceStats,
  getAdminWithdrawals,
} from "@/lib/marketplace/queries";
import { getMarketplaceSettings } from "@/lib/marketplace/access";
import { MarketplaceSettingsForm, PaymentReviewControls, WithdrawalReviewControls } from "@/components/marketplace/admin-controls";
import { Pill, orderStatusTone, withdrawalStatusTone } from "@/components/marketplace/ui";
import { formatDateTime, formatEgp, ORDER_STATUS_LABEL, WITHDRAWAL_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

function AdminStat({ icon: Icon, label, value, tone }: { icon: typeof Users; label: string; value: string; tone: string }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className={`grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-ink shadow-hard-sm ${tone}`}><Icon className="size-5" /></span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-black text-ink-soft">{label}</p>
        <p className="truncate font-display text-2xl leading-tight tabular-nums">{value}</p>
      </div>
    </div>
  );
}

export default async function OwnerMarketplaceOverviewPage() {
  const [stats, ordersRows, pendingWithdrawals, settings] = await Promise.all([
    getAdminMarketplaceStats(),
    getAdminMarketplaceOrders(150),
    getAdminWithdrawals("pending"),
    getMarketplaceSettings(),
  ]);

  const pendingOrders = ordersRows.filter((r) => r.order.status === "pending");
  const recentOrders = ordersRows.filter((r) => r.order.status !== "pending").slice(0, 8);

  return (
    <div className="flex flex-col gap-8">
      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <AdminStat icon={Users} label="بائعون معتمدون" value={String(stats.sellersApproved)} tone="bg-lime" />
        <AdminStat icon={Clock} label="طلبات بائعين جديدة" value={String(stats.applicationsPending)} tone="bg-peach" />
        <AdminStat icon={Package} label="منتجات بانتظار المراجعة" value={String(stats.productsPending)} tone="bg-peach" />
        <AdminStat icon={ReceiptText} label="مدفوعات بانتظار التأكيد" value={String(stats.ordersPendingPayment)} tone="bg-peach" />
        <AdminStat icon={Wallet} label="سحوبات بانتظار المراجعة" value={String(stats.withdrawalsPending)} tone="bg-lilac" />
        <AdminStat icon={TicketPercent} label="كوبونات" value={String(stats.couponsTotal)} tone="bg-sky" />
        <AdminStat icon={TrendingUp} label="إجمالي المبيعات المدفوعة" value={formatEgp(stats.gmvCents)} tone="bg-mint" />
        <AdminStat icon={Coins} label="عمولة المنصة" value={formatEgp(stats.commissionCents)} tone="bg-lime" />
        <AdminStat icon={Banknote} label="قيمة السحوبات المعلقة" value={formatEgp(stats.withdrawalsPendingCents)} tone="bg-lilac" />
        <AdminStat icon={Store} label="إجمالي البائعين" value={String(stats.sellersTotal)} tone="bg-white" />
        <AdminStat icon={Package} label="إجمالي المنتجات" value={String(stats.productsTotal)} tone="bg-white" />
        <AdminStat icon={ReceiptText} label="طلبات السوق" value={String(stats.ordersTotal)} tone="bg-white" />
      </div>

      {/* Queues */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* Payment review */}
        <section className="card overflow-hidden">
          <header className="flex items-center justify-between gap-3 border-b-2 border-ink bg-paper px-5 py-4">
            <h2 className="flex items-center gap-2 font-display text-2xl"><ReceiptText className="size-5" /> مراجعة المدفوعات ({pendingOrders.length})</h2>
            <Link href="/owner/marketplace/sellers" className="text-xs font-black text-flame hover:underline">إدارة البائعين</Link>
          </header>
          {pendingOrders.length === 0 ? (
            <p className="p-6 text-sm font-bold text-muted">لا توجد مدفوعات معلقة. الإيصال لا يؤكد الدفع — فقط زر التأكيد اليدوي يسجّل العمولة والأرباح.</p>
          ) : (
            <ul className="divide-y-2 divide-ink/10">
              {pendingOrders.slice(0, 12).map(({ order, buyerName, storeName }) => (
                <li key={order.id} className="flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-xl" dir="ltr">{order.orderNumber}</p>
                      <p className="text-xs font-bold text-ink-soft">
                        {buyerName ?? order.buyerName} · {order.buyerPhone && <span dir="ltr">{order.buyerPhone}</span>} · متجر {storeName ?? "—"} · {formatDateTime(order.createdAt)}
                      </p>
                      <p className="mt-1 font-display text-2xl tabular-nums">{formatEgp(order.totalCents)}</p>
                    </div>
                    <Pill tone={orderStatusTone(order.status)}>{ORDER_STATUS_LABEL[order.status]}</Pill>
                  </div>
                  {order.paymentProofUrl ? (
                    <a href={order.paymentProofUrl} target="_blank" rel="noopener noreferrer" className="w-fit overflow-hidden rounded-2xl border-2 border-ink">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={order.paymentProofUrl} alt="إيصال الدفع" className="max-h-52 object-cover" />
                    </a>
                  ) : (
                    <p className="rounded-xl bg-paper px-3 py-2 text-xs font-bold text-muted">لم يرفع العميل إيصالاً بعد.</p>
                  )}
                  {order.paymentProofNote ? <p className="text-xs font-semibold">ملاحظة العميل: {order.paymentProofNote}</p> : null}
                  <PaymentReviewControls orderId={order.id} hasProof={Boolean(order.paymentProofUrl)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Withdrawals review */}
        <section className="card overflow-hidden">
          <header className="flex items-center gap-2 border-b-2 border-ink bg-paper px-5 py-4">
            <Wallet className="size-5" />
            <h2 className="font-display text-2xl">طلبات السحب المعلقة ({pendingWithdrawals.length})</h2>
          </header>
          {pendingWithdrawals.length === 0 ? (
            <p className="p-6 text-sm font-bold text-muted">لا توجد طلبات سحب معلقة.</p>
          ) : (
            <ul className="divide-y-2 divide-ink/10">
              {pendingWithdrawals.map(({ request, sellerName }) => (
                <li key={request.id} className="flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-black">{sellerName}</p>
                      <p className="mt-0.5 font-display text-2xl tabular-nums">{formatEgp(request.amountCents)}</p>
                      <p className="mt-1 text-xs font-bold text-ink-soft" dir="ltr">{request.method} · {request.accountDetails} · {request.accountName}</p>
                      <p className="text-[11px] font-semibold text-muted">{formatDateTime(request.createdAt)}</p>
                    </div>
                    <Pill tone={withdrawalStatusTone(request.status)}>{WITHDRAWAL_STATUS_LABEL[request.status]}</Pill>
                  </div>
                  <WithdrawalReviewControls requestId={request.id} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent paid orders */}
      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-paper px-5 py-4">
          <h2 className="font-display text-2xl">أحدث الطلبات المؤكدة/الملغاة</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b-2 border-ink/10">
                <th className="px-4 py-3 text-start font-display">الطلب</th>
                <th className="px-4 py-3 text-start font-display">العميل</th>
                <th className="px-4 py-3 text-start font-display">المتجر</th>
                <th className="px-4 py-3 text-start font-display">التاريخ</th>
                <th className="px-4 py-3 text-start font-display">الحالة</th>
                <th className="px-4 py-3 text-end font-display">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink/10">
              {recentOrders.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-sm font-bold text-muted">لا توجد طلبات مؤكدة بعد — جرّب الشراء بحساب عميل ثم أكّد الدفع من هنا.</td></tr>
              ) : recentOrders.map(({ order, buyerName, storeName }) => (
                <tr key={order.id}>
                  <td className="px-4 py-3 text-xs font-black" dir="ltr">{order.orderNumber}</td>
                  <td className="px-4 py-3 text-sm font-bold">{buyerName ?? order.buyerName}</td>
                  <td className="px-4 py-3 text-sm font-bold">{storeName ?? "—"}</td>
                  <td className="px-4 py-3 text-xs font-semibold">{formatDateTime(order.createdAt)}</td>
                  <td className="px-4 py-3"><Pill tone={orderStatusTone(order.status)}>{ORDER_STATUS_LABEL[order.status] ?? order.status}</Pill></td>
                  <td className="px-4 py-3 text-end font-black tabular-nums">{formatEgp(order.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <MarketplaceSettingsForm settings={settings} />
    </div>
  );
}
