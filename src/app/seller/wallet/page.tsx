import { Banknote, Clock3, Landmark, TrendingUp, Wallet as WalletIcon } from "lucide-react";
import { getSellerContext } from "@/lib/marketplace/access";
import { getSellerTransactions, getSellerWallet, getSellerWithdrawals } from "@/lib/marketplace/queries";
import { PageHeader, StatCardLite, Td, Th } from "@/components/marketplace/seller-ui";
import { Pill, withdrawalStatusTone } from "@/components/marketplace/ui";
import { WithdrawalForm } from "@/components/marketplace/seller-controls";
import { getMarketplaceSettings } from "@/lib/marketplace/access";
import { formatDateTime, formatEgp, WITHDRAWAL_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

const TX_LABEL: Record<string, string> = {
  order_earning_pending: "ربح مبيعات (معلق)",
  earning_settled: "أرباح متاحة بعد التسليم",
  withdrawal_hold: "حجز طلب سحب",
  withdrawal_paid: "سحب محوَّل",
  withdrawal_refund: "إعادة رفض سحب",
  manual_adjustment: "تسوية يدوية",
};

export default async function SellerWalletPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const [wallet, withdrawals, transactions, settings] = await Promise.all([
    getSellerWallet(ctx.seller.id),
    getSellerWithdrawals(ctx.seller.id),
    getSellerTransactions(ctx.seller.id, 100),
    getMarketplaceSettings(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-7">
      <PageHeader eyebrow="النظام المالي" title="الأرباح والمحفظة والسحب" description="تُحسب العمولة وصافي ربحك على الخادم عند تأكيد المالك للدفع. الأرباح المعلقة تُصبح متاحة بعد تسليم المنتج، ويمكنك طلب سحبها ليراجعه المالك يدوياً." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCardLite icon={WalletIcon} label="الرصيد المتاح" value={formatEgp(wallet?.availableCents ?? 0)} tone="bg-lime" hint="قابل لطلب السحب" />
        <StatCardLite icon={Clock3} label="أرباح معلقة" value={formatEgp(wallet?.pendingCents ?? 0)} tone="bg-peach" hint="تتحرر بعد التسليم" />
        <StatCardLite icon={Landmark} label="قيد السحب / تم سحبه" value={formatEgp(wallet?.heldCents ?? 0)} tone="bg-lilac" hint={`إجمالي المسحوب: ${formatEgp(wallet?.withdrawnCents ?? 0)}`} />
        <StatCardLite icon={TrendingUp} label="إجمالي أرباحك" value={formatEgp(wallet?.totalEarnedCents ?? 0)} tone="bg-sky" hint={`عمولة المنصة المسجلة: ${formatEgp(wallet?.totalCommissionCents ?? 0)}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <WithdrawalForm availableCents={wallet?.availableCents ?? 0} minEgp={settings.minWithdrawalEgp} />

        <section className="card overflow-hidden">
          <header className="flex items-center gap-2 border-b-2 border-ink bg-paper px-5 py-4">
            <Banknote className="size-5" />
            <h2 className="font-display text-2xl">طلبات السحب</h2>
          </header>
          {withdrawals.length === 0 ? (
            <p className="p-6 text-sm font-bold text-muted">لا توجد طلبات سحب بعد.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead><tr className="border-b-2 border-ink/10"><Th>التاريخ</Th><Th>المبلغ</Th><Th>الطريقة</Th><Th>الحالة</Th><Th>مراجعة المالك</Th></tr></thead>
                <tbody className="divide-y-2 divide-ink/10">
                  {withdrawals.map((w) => (
                    <tr key={w.id}>
                      <Td><span className="text-xs">{formatDateTime(w.createdAt)}</span></Td>
                      <Td><span className="font-black tabular-nums">{formatEgp(w.amountCents)}</span></Td>
                      <Td><span className="text-xs font-bold" dir="ltr">{w.method}</span><span className="block text-[11px] text-muted" dir="ltr">{w.accountDetails}</span></Td>
                      <Td><Pill tone={withdrawalStatusTone(w.status)}>{WITHDRAWAL_STATUS_LABEL[w.status] ?? w.status}</Pill></Td>
                      <Td><span className="text-[11px] font-bold text-ink-soft">{w.adminNote || w.transferReference || "—"}</span></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-paper px-5 py-4">
          <h2 className="font-display text-2xl">السجل المالي الكامل</h2>
          <p className="text-xs font-bold text-ink-soft">كل عملية بيع وعمولة وحركة محفظة مسجلة هنا ولا يمكن تعديلها من قبل البائع.</p>
        </header>
        {transactions.length === 0 ? (
          <p className="p-6 text-sm font-bold text-muted">لا توجد حركات بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b-2 border-ink/10">
                  <Th>التاريخ</Th><Th>النوع</Th><Th>البيان</Th><Th className="text-end">المبلغ</Th><Th className="text-end">الرصيد المتاح بعدها</Th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink/10">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <Td><span className="whitespace-nowrap text-xs">{formatDateTime(tx.createdAt)}</span></Td>
                    <Td><Pill tone="gray">{TX_LABEL[tx.type] ?? tx.type}</Pill></Td>
                    <Td><span className="text-xs font-semibold">{tx.note}</span></Td>
                    <Td className="text-end"><span className={`font-black tabular-nums ${tx.direction === "credit" ? "" : "text-flame"}`}>{tx.direction === "credit" ? "+" : "-"}{formatEgp(tx.amountCents)}</span></Td>
                    <Td className="text-end"><span className="text-xs font-bold tabular-nums">{formatEgp(tx.balanceAvailableAfterCents)}</span></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
