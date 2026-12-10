import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { commissions, orders, sellerWallets, sellerWalletTransactions, withdrawalRequests } from "@/db/schema";
import { SubmitButton } from "@/components/market/client";
import { Flash, PageTitle, StatusChip } from "@/components/market/ui";
import { StatCard } from "@/components/ui";
import { requestWithdrawalAction } from "@/app/seller/actions";
import { releaseMaturedEarnings } from "@/lib/finance";
import { bpsToPercent, formatDateAr, formatMoney, getCurrentSeller, getMarketSettings, WITHDRAWAL_STATUS_LABELS } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

const TX_LABELS: Record<string, string> = {
  sale: "ربح بيع (معلق)",
  release: "تحرير أرباح",
  withdrawal_hold: "حجز لطلب سحب",
  withdrawal_paid: "تحويل سحب",
  withdrawal_rejected: "إلغاء حجز سحب",
  refund_reversal: "عكس بسبب استرداد",
  adjustment_credit: "تسوية يدوية (إضافة)",
  adjustment_debit: "تسوية يدوية (خصم)",
};
const BUCKET_LABELS: Record<string, string> = { pending: "معلق", available: "متاح", reserved: "محجوز", withdrawn: "مسحوب" };

export default async function SellerWallet({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  const sellerId = ctx.seller.id;
  await releaseMaturedEarnings(sellerId);

  const [[wallet], withdrawals, ledger, comms, settings] = await Promise.all([
    db.select().from(sellerWallets).where(eq(sellerWallets.sellerId, sellerId)),
    db.select().from(withdrawalRequests).where(eq(withdrawalRequests.sellerId, sellerId)).orderBy(desc(withdrawalRequests.createdAt)).limit(50),
    db.select().from(sellerWalletTransactions).where(eq(sellerWalletTransactions.sellerId, sellerId)).orderBy(desc(sellerWalletTransactions.createdAt)).limit(100),
    db
      .select({ c: commissions, number: orders.orderNumber })
      .from(commissions)
      .innerJoin(orders, eq(orders.id, commissions.orderId))
      .where(eq(commissions.sellerId, sellerId))
      .orderBy(desc(commissions.createdAt))
      .limit(100),
    getMarketSettings(),
  ]);

  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker="المحفظة" title="الأرباح والسحب" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="أرباح معلقة" value={formatMoney(wallet?.pendingCents)} hint={`فترة الضمان ${settings.earningsHoldDays} يوم`} tone="bg-peach" />
        <StatCard label="متاح للسحب" value={formatMoney(wallet?.availableCents)} tone="bg-lime" />
        <StatCard label="قيد السحب" value={formatMoney(wallet?.reservedCents)} tone="bg-sky" />
        <StatCard label="تم سحبه" value={formatMoney(wallet?.withdrawnCents)} hint={`إجمالي الأرباح ${formatMoney(wallet?.lifetimeEarningsCents)}`} tone="bg-mint" />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <section className="card self-start bg-white p-5">
          <h2 className="font-display text-2xl">طلب سحب أرباح</h2>
          <p className="mt-1 text-sm font-bold text-ink-soft">الحد الأدنى {formatMoney(settings.minWithdrawalCents)}. يُحجز المبلغ فوراً ويُحوّل بعد مراجعة المالك.</p>
          <form action={requestWithdrawalAction} className="mt-4 grid gap-3">
            <div><label className="label">المبلغ (ج.م)</label><input name="amount" required inputMode="decimal" className="field" placeholder={String((wallet?.availableCents ?? 0) / 100)} /></div>
            <div>
              <label className="label">وسيلة التحويل</label>
              <select name="method" defaultValue={ctx.seller.payoutMethod || "instapay"} className="field">
                <option value="instapay">InstaPay</option>
                <option value="vodafone_cash">فودافون كاش</option>
                <option value="bank_transfer">تحويل بنكي</option>
              </select>
            </div>
            <div><label className="label">بيانات التحويل</label><textarea name="details" rows={2} defaultValue={ctx.seller.payoutDetails} className="field" placeholder="رقم المحفظة / IBAN / اسم صاحب الحساب" /></div>
            <SubmitButton className="btn btn-flame" confirm="تأكيد طلب السحب؟">إرسال طلب السحب</SubmitButton>
          </form>
        </section>

        <section className="card bg-white p-5">
          <h2 className="font-display text-2xl">طلبات السحب</h2>
          {withdrawals.length ? (
            <ul className="mt-3 grid gap-2">
              {withdrawals.map((w) => {
                const st = WITHDRAWAL_STATUS_LABELS[w.status] ?? { label: w.status, tone: "bg-white" };
                return (
                  <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
                    <div><p className="font-bold tabular-nums">{formatMoney(w.amountCents)} · {w.method}</p><p className="text-xs text-muted">{formatDateAr(w.createdAt)}{w.transferReference ? ` · مرجع ${w.transferReference}` : ""}{w.adminNote ? ` · ${w.adminNote}` : ""}</p></div>
                    <StatusChip {...st} />
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-3 font-bold text-muted">لا توجد طلبات سحب.</p>}
        </section>
      </div>

      <section className="card mt-8 overflow-x-auto bg-white">
        <h2 className="p-5 pb-2 font-display text-2xl">سجل العمولات</h2>
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-y-2 border-ink bg-paper"><tr className="[&>th]:p-3 [&>th]:text-start"><th>الطلب</th><th>المدفوع</th><th>النسبة</th><th>نصيب المنصة</th><th>ربحك</th><th>الحالة</th><th>متاح في</th></tr></thead>
          <tbody>
            {comms.map(({ c, number }) => (
              <tr key={c.id} className="border-b border-ink/15 [&>td]:p-3">
                <td dir="ltr" className="text-start font-bold">{number}</td>
                <td className="tabular-nums">{formatMoney(c.paidCents)}</td>
                <td>{bpsToPercent(c.rateBps)}</td>
                <td className="tabular-nums">{formatMoney(c.platformFeeCents)}</td>
                <td className="font-bold tabular-nums">{formatMoney(c.sellerEarningCents)}</td>
                <td><span className={`chip ${c.status === "available" ? "bg-mint" : c.status === "pending" ? "bg-peach" : "bg-rose"}`}>{c.status === "available" ? "متاح" : c.status === "pending" ? "معلق" : "معكوس"}</span></td>
                <td className="text-xs">{formatDateAr(c.availableAt)}</td>
              </tr>
            ))}
            {!comms.length ? <tr><td colSpan={7} className="p-5 font-bold text-muted">لا توجد عمولات بعد.</td></tr> : null}
          </tbody>
        </table>
      </section>

      <section className="card mt-8 overflow-x-auto bg-white">
        <h2 className="p-5 pb-2 font-display text-2xl">السجل المالي للمحفظة</h2>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-y-2 border-ink bg-paper"><tr className="[&>th]:p-3 [&>th]:text-start"><th>التاريخ</th><th>العملية</th><th>الرصيد</th><th>المبلغ</th><th>الرصيد بعد</th><th>ملاحظة</th></tr></thead>
          <tbody>
            {ledger.map((t) => (
              <tr key={t.id} className="border-b border-ink/15 [&>td]:p-3">
                <td className="text-xs">{formatDateAr(t.createdAt)}</td>
                <td className="font-bold">{TX_LABELS[t.type] ?? t.type}</td>
                <td>{BUCKET_LABELS[t.bucket] ?? t.bucket}</td>
                <td dir="ltr" className={`text-start font-bold tabular-nums ${t.amountCents < 0 ? "text-flame" : ""}`}>{t.amountCents > 0 ? "+" : ""}{(t.amountCents / 100).toFixed(2)}</td>
                <td className="tabular-nums">{formatMoney(t.balanceAfterCents)}</td>
                <td className="text-xs text-ink-soft">{t.note || t.referenceId}</td>
              </tr>
            ))}
            {!ledger.length ? <tr><td colSpan={6} className="p-5 font-bold text-muted">لا توجد حركات بعد.</td></tr> : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
