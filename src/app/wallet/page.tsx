import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { Banknote, Download, Gift, Receipt, ShieldCheck, Wallet } from "lucide-react";
import { db } from "@/db";
import { topupRequests } from "@/db/schema";
import { SiteHeader } from "@/components/site-header";
import { SubmitButton } from "@/components/market/client";
import { Flash, StatusChip } from "@/components/market/ui";
import { requestTopupAction } from "@/app/wallet-actions";
import { getCurrentUser } from "@/lib/auth";
import { formatDateAr, formatMoney, getMarketSettings } from "@/lib/marketplace";
import { getAppRole, getUserPurchasedProducts, getWalletSummary, getWalletTransactions } from "@/lib/wallet";
import { createDownloadTicket } from "@/lib/download-link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "محفظتي", robots: { index: false, follow: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

const TX_LABEL: Record<string, string> = { topup: "شحن رصيد", purchase: "شراء هدية", refund: "استرداد", adjustment: "تسوية" };
const METHOD_LABEL: Record<string, string> = { vodafone_cash: "فودافون كاش", instapay: "إنستاباي", bank_transfer: "تحويل بنكي" };
const TOPUP_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: "قيد المراجعة", tone: "bg-peach" },
  approved: { label: "تم الشحن", tone: "bg-mint" },
  rejected: { label: "مرفوض", tone: "bg-rose" },
};

export default async function WalletPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/wallet");

  const [wallet, txs, purchases, requests, settings, role] = await Promise.all([
    getWalletSummary(user.id),
    getWalletTransactions(user.id, 30),
    getUserPurchasedProducts(user.id),
    db.select().from(topupRequests).where(eq(topupRequests.userId, user.id)).orderBy(desc(topupRequests.createdAt)).limit(10),
    getMarketSettings(),
    getAppRole(user.id),
  ]);

  return (
    <>
      <SiteHeader />
      <main className="page-enter mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <Flash ok={sp.ok} err={sp.err} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="chip bg-lime">محفظة داخلية</span>
            <h1 className="mt-3 font-display text-[clamp(2.2rem,6vw,3.6rem)] leading-tight">محفظتي</h1>
            <p className="font-bold text-ink-soft">{user.name} · {user.email}</p>
          </div>
          <div className="card bg-ink px-6 py-4 text-paper">
            <p className="text-sm font-bold">الرصيد الحالي</p>
            <p className="font-display text-4xl tabular-nums">{formatMoney(Math.round(wallet.balance * 100))}</p>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="card bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-2xl"><Banknote className="size-6" /> شحن الرصيد يدوياً</h2>
            <div className="mt-3 rounded-2xl border-2 border-ink bg-paper p-4 text-sm font-bold leading-7">
              <p className="flex items-center gap-2"><ShieldCheck className="size-4" /> {settings.paymentInstructions}</p>
              <p className="mt-2 text-xs text-muted">لا توجد بوابة دفع ولا يتم إضافة أي رصيد تلقائياً. الإدارة تراجع التحويل ثم تشحن الرصيد.</p>
            </div>
            <form action={requestTopupAction} className="mt-4 grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="amount">المبلغ (ج.م)</label><input id="amount" name="amount" required inputMode="decimal" className="field" placeholder="100" /></div>
                <div>
                  <label className="label" htmlFor="method">وسيلة التحويل</label>
                  <select id="method" name="method" required className="field" defaultValue="vodafone_cash">
                    <option value="vodafone_cash">فودافون كاش</option>
                    <option value="instapay">إنستاباي</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                  </select>
                </div>
              </div>
              <div><label className="label" htmlFor="reference">رقم عملية التحويل</label><input id="reference" name="reference" required dir="ltr" className="field" placeholder="TX123456" /></div>
              <div>
                <label className="label" htmlFor="proof">صورة إثبات التحويل (اختياري)</label>
                <input id="proof" name="proof" type="file" accept="image/png,image/jpeg,image/webp" className="field" />
                <p className="mt-1 text-xs font-semibold text-muted">تُضغط الصورة وتُحفظ في bucket خاص (farha-pied) ولا يراها غير الإدارة.</p>
              </div>
              <SubmitButton className="btn btn-flame">إرسال طلب الشحن</SubmitButton>
            </form>
          </section>

          <section className="grid content-start gap-6">
            <div className="card bg-white p-5">
              <h2 className="flex items-center gap-2 font-display text-2xl"><Receipt className="size-6" /> طلبات الشحن</h2>
              {requests.length ? (
                <ul className="mt-3 grid gap-2">
                  {requests.map((r) => {
                    const st = TOPUP_LABEL[r.status] ?? { label: r.status, tone: "bg-white" };
                    return (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
                        <div>
                          <p className="font-bold tabular-nums">{Number(r.amount).toFixed(2)} ج.م · {METHOD_LABEL[r.method]}</p>
                          <p className="text-xs text-muted">{formatDateAr(r.createdAt)} · <span dir="ltr">{r.payerReference}</span></p>
                          {r.note ? <p className="text-xs text-ink-soft">{r.note}</p> : null}
                        </div>
                        <StatusChip {...st} />
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-3 font-bold text-muted">لا توجد طلبات شحن بعد.</p>}
            </div>
            <div className="card bg-white p-5">
              <h2 className="flex items-center gap-2 font-display text-2xl"><Wallet className="size-6" /> سجل الحركات</h2>
              {txs.length ? (
                <ul className="mt-3 grid gap-2">
                  {txs.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
                      <div>
                        <p className="font-bold">{TX_LABEL[t.type] ?? t.type} · <span dir="ltr">{t.reference.slice(0, 18)}</span></p>
                        <p className="text-xs text-muted">{formatDateAr(t.createdAt)}</p>
                      </div>
                      <div className="text-end">
                        <p dir="ltr" className={`font-display text-xl tabular-nums ${Number(t.amount) < 0 ? "text-flame" : ""}`}>{Number(t.amount) > 0 ? "+" : ""}{Number(t.amount).toFixed(2)}</p>
                        <p className="text-xs font-bold text-muted">الرصيد {Number(t.balanceAfter).toFixed(2)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 font-bold text-muted">لا توجد حركات مالية بعد.</p>}
            </div>
          </section>
        </div>

        <section className="card mt-8 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-2xl"><Gift className="size-6" /> مشترياتي وتحميلاتها</h2>
            {role === "admin" ? <Link href="/owner/wallet" className="btn btn-lime btn-sm">إدارة المحافظ</Link> : null}
          </div>
          {purchases.length ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {purchases.map((p) => (
                <li key={p.orderId} className="rounded-2xl border-2 border-ink bg-paper p-4">
                  <p className="font-display text-xl leading-tight">{p.title}</p>
                  <p className="text-xs font-bold text-muted">{p.orderNumber} · {formatDateAr(p.createdAt)}</p>
                  <p className="mt-1 text-sm font-bold">التحميلات: {p.downloadCount} / {p.downloadLimit}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={`/marketplace/${p.slug}`} className="btn btn-white btn-sm">صفحة الهدية</Link>
                    {p.hasFile ? (
                      <a href={`/api/download?order=${p.orderId}&t=${encodeURIComponent(createDownloadTicket(user.id, p.orderId))}`} target="_blank" rel="noreferrer" className="btn btn-lime btn-sm">
                        <Download className="size-4" /> تحميل الملف
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 font-bold text-muted">لم تشترِ أي هدية بعد. <Link href="/marketplace" className="underline">تصفح السوق</Link>.</p>
          )}
          <p className="mt-4 text-xs font-semibold text-muted">روابط التحميل تُصدر من السيرفر بعد التحقق من الطلب، وصلاحيتها 60 ثانية فقط، ولكل طلب عدد تحميلات محدود.</p>
        </section>
      </main>
    </>
  );
}
