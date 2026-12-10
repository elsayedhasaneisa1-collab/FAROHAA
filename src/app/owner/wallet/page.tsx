import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, Banknote, Building2, ClipboardCheck, Gauge, ShieldCheck, Users } from "lucide-react";
import { db } from "@/db";
import { shops, userRoles, users, wallets } from "@/db/schema";
import { SubmitButton } from "@/components/market/client";
import { Flash, StatusChip } from "@/components/market/ui";
import { StatCard } from "@/components/ui";
import { adminAdjustAction, adminTopupAction, reconcileAction, reviewTopupAction, setRoleAction, shopDecisionAction } from "@/app/owner/wallet-actions";
import { getCurrentUser } from "@/lib/auth";
import { formatDateAr, formatMoney } from "@/lib/marketplace";
import { getAdminOverview, getAppRole, getIncidents, getPendingTopups, getRecentAudit } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "إدارة المحافظ", robots: { index: false, follow: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

const METHOD_LABEL: Record<string, string> = { vodafone_cash: "فودافون كاش", instapay: "إنستاباي", bank_transfer: "تحويل بنكي" };
const ROLE_LABEL: Record<string, string> = { admin: "أدمن", seller: "بائع", customer: "عميل" };

export default async function OwnerWalletPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getAppRole(user.id);
  if (role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="card grid place-items-center p-8">
          <ShieldCheck className="size-12 text-flame" />
          <h1 className="mt-3 font-display text-3xl">منطقة الإدارة فقط</h1>
          <p className="mt-2 font-bold text-ink-soft">هذه الصفحة تتحقق من دورك في قاعدة البيانات مباشرة، وإخفاء الأزرار ليس حماية.</p>
          <Link href="/" className="btn btn-ink mt-6">الرئيسية</Link>
        </div>
      </main>
    );
  }

  const [overview, pending, incidents, audit, shopRows, walletUsers, admins] = await Promise.all([
    getAdminOverview(),
    getPendingTopups(),
    getIncidents(),
    getRecentAudit(30),
    db.select({ shop: shops, owner: { email: users.email, name: users.name } }).from(shops).innerJoin(users, eq(users.id, shops.ownerId)).orderBy(desc(shops.createdAt)).limit(30),
    db
      .select({ userId: wallets.userId, balance: wallets.balance, updatedAt: wallets.updatedAt, email: users.email, name: users.name, role: userRoles.role })
      .from(wallets)
      .innerJoin(users, eq(users.id, wallets.userId))
      .leftJoin(userRoles, eq(userRoles.userId, wallets.userId))
      .orderBy(desc(wallets.balance))
      .limit(50),
    db.select({ userId: userRoles.userId, email: users.email }).from(userRoles).innerJoin(users, eq(users.id, userRoles.userId)).where(eq(userRoles.role, "admin")),
  ]);

  return (
    <main className="page-enter mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/owner" className="inline-flex items-center gap-1 text-sm font-bold text-ink-soft hover:underline"><ArrowRight className="size-4" /> لوحة المالك</Link>
          <h1 className="font-display text-[clamp(2.2rem,6vw,3.4rem)] leading-tight">المحفظة والشحن اليدوي</h1>
          <p className="font-bold text-ink-soft">لا بوابة دفع ولا Webhook: كل رصيد يُضاف بعد تحقق بشري من تحويل حقيقي.</p>
        </div>
        <form action={reconcileAction}><SubmitButton className="btn btn-ink btn-sm" confirm="مراجعة كل المحافظ ومطابقة السجل؟">مراجعة الأرصدة الآن</SubmitButton></form>
      </div>
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="إجمالي الأرصدة" value={formatMoney(Math.round(overview.totalBalance * 100))} hint={`${overview.wallets} محفظة`} tone="bg-lime" />
        <StatCard label="إجمالي الشحنات" value={formatMoney(Math.round(overview.totalTopups * 100))} hint={`${overview.paidOrders} طلب مدفوع`} tone="bg-mint" />
        <StatCard label="المشتريات من الرصيد" value={formatMoney(Math.round(overview.totalSpent * 100))} tone="bg-peach" />
        <StatCard label="فروقات محاسبية" value={String(overview.incidents)} hint="مراجعة الرصيد = مجموع الحركات" tone={overview.incidents ? "bg-rose" : "bg-white"} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Banknote className="size-6" /> شحن يدوي مباشر</h2>
          <p className="mt-1 text-sm font-bold text-ink-soft">الشحن محمي بـ RLS + function أدمن + رقم مرجع فريد + سجل تدقيق. الحد الأقصى من جدول config.</p>
          <form action={adminTopupAction} className="mt-3 grid gap-3">
            <div><label className="label">بريد العميل</label><input name="email" type="email" required dir="ltr" className="field" placeholder="customer@example.com" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">المبلغ (ج.م)</label><input name="amount" required inputMode="decimal" className="field" /></div>
              <div><label className="label">رقم التحويل المرجعي</label><input name="reference" required dir="ltr" className="field" /></div>
            </div>
            <input name="note" className="field" placeholder="ملاحظة (اختياري)" />
            <SubmitButton className="btn btn-flame">شحن الرصيد</SubmitButton>
          </form>
        </section>

        <section className="card bg-white p-5">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Users className="size-6" /> تسوية يدوية</h2>
          <p className="mt-1 text-sm font-bold text-ink-soft">استخدمها لتصحيح خطأ أو تعويض. تُسجّل في سجل التدقيق مع سببها ولا يمكن حذفها.</p>
          <form action={adminAdjustAction} className="mt-3 grid gap-3">
            <select name="userId" required className="field" defaultValue="">
              <option value="" disabled>اختر المستخدم</option>
              {walletUsers.map((w) => <option key={w.userId} value={w.userId}>{w.email} — {Number(w.balance).toFixed(2)} ج.م</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">المبلغ (+/−)</label><input name="amount" required dir="ltr" className="field" placeholder="50 أو -50" /></div>
              <div><label className="label">مرجع فريد</label><input name="reference" required dir="ltr" className="field" /></div>
            </div>
            <input name="note" required minLength={5} className="field" placeholder="سبب التسوية (إلزامي)" />
            <SubmitButton className="btn btn-ink" confirm="تسجيل التسوية؟">تسجيل التسوية</SubmitButton>
          </form>
        </section>
      </div>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 font-display text-3xl"><ClipboardCheck className="size-7" /> طلبات شحن بانتظار المراجعة ({pending.length})</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {pending.map((t) => (
            <article key={t.id} className="card bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-2xl tabular-nums">{Number(t.amount).toFixed(2)} ج.م</p>
                  <p className="text-sm font-bold">{t.name} · <span dir="ltr">{t.email}</span></p>
                  <p className="text-sm font-bold">{METHOD_LABEL[t.method]} · <span dir="ltr">{t.payerReference}</span></p>
                  <p className="text-xs text-muted">{formatDateAr(t.createdAt)}</p>
                </div>
                <StatusChip label="قيد المراجعة" tone="bg-peach" />
              </div>
              {t.proofUrl && (t.proofUrl.startsWith("/api/media/") || t.proofUrl.startsWith("https://")) ? (
                <a href={t.proofUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.proofUrl} alt="إثبات الدفع" className="h-32 rounded-xl border-2 border-ink object-cover" />
                </a>
              ) : <p className="mt-2 text-xs font-bold text-muted">لم يُرفع إثبات دفع.</p>}
              <form action={reviewTopupAction} className="mt-3 grid gap-2">
                <input type="hidden" name="requestId" value={t.id} />
                <input name="note" className="field" placeholder="ملاحظة المراجعة" />
                <div className="flex gap-2">
                  <SubmitButton name="decision" value="approve" className="btn btn-lime btn-sm flex-1" confirm="تحققت من التحويل الفعلي؟ سيُضاف المبلغ للرصيد فوراً.">اعتماد وشحن</SubmitButton>
                  <SubmitButton name="decision" value="reject" className="btn btn-white btn-sm">رفض</SubmitButton>
                </div>
              </form>
            </article>
          ))}
          {!pending.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد طلبات شحن معلقة.</p> : null}
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Building2 className="size-6" /> اعتماد المكتبات</h2>
          <ul className="mt-3 grid gap-2">
            {shopRows.map(({ shop, owner }) => (
              <li key={shop.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
                <div className="min-w-0">
                  <p className="font-bold">{shop.name}</p>
                  <p className="text-xs text-muted">{owner.email} · {formatDateAr(shop.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`chip ${shop.status === "approved" ? "bg-mint" : shop.status === "pending" ? "bg-peach" : "bg-rose"}`}>{shop.status === "approved" ? "معتمد" : shop.status === "pending" ? "معلق" : "موقوف"}</span>
                  <form action={shopDecisionAction} className="flex gap-1">
                    <input type="hidden" name="shopId" value={shop.id} />
                    <input type="hidden" name="approve" value={shop.status === "approved" ? "0" : "1"} />
                    <SubmitButton className={`btn btn-sm ${shop.status === "approved" ? "btn-white" : "btn-lime"}`}>{shop.status === "approved" ? "إيقاف" : "اعتماد"}</SubmitButton>
                  </form>
                </div>
              </li>
            ))}
            {!shopRows.length ? <li className="font-bold text-muted">لا توجد مكتبات.</li> : null}
          </ul>
        </section>

        <section className="card bg-white p-5">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Gauge className="size-6" /> الفروقات والتنبيهات</h2>
          {incidents.length ? (
            <ul className="mt-3 grid gap-2">
              {incidents.map((i) => (
                <li key={i.id} className="rounded-2xl border-2 border-ink bg-rose p-3 text-sm font-bold">
                  محفظة {i.userId.slice(0, 8)} · الرصيد {Number(i.balance).toFixed(2)} · السجل {Number(i.ledgerSum).toFixed(2)} · الفرق {Number(i.difference).toFixed(2)}
                  <span className="block text-xs font-semibold">{formatDateAr(i.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 font-bold text-muted">لا توجد فروقات — كل الأرصدة مطابقة للسجل.</p>}
          <p className="mt-4 text-xs font-semibold text-muted">آخر 24 ساعة: {overview.actions24h} عملية مسجلة · طلبات شحن معلقة {overview.pendingTopups} · مكتبات معلقة {overview.pendingShops}</p>
          <p className="mt-2 text-xs font-semibold text-muted">{admins.length} حساب أدمن: {admins.map((a) => a.email).join("، ")}</p>
        </section>
      </div>

      <section className="card mt-8 overflow-x-auto bg-white">
        <h2 className="p-5 pb-2 font-display text-2xl">أرصدة المستخدمين والأدوار</h2>
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-y-2 border-ink bg-paper"><tr className="[&>th]:p-3 [&>th]:text-start"><th>المستخدم</th><th>الرصيد</th><th>الدور</th><th>آخر تحديث</th><th>تغيير الدور</th></tr></thead>
          <tbody>
            {walletUsers.map((w) => (
              <tr key={w.userId} className="border-b border-ink/15 [&>td]:p-3">
                <td><p className="font-bold">{w.name}</p><p dir="ltr" className="text-start text-xs text-muted">{w.email}</p></td>
                <td className="font-display text-xl tabular-nums">{Number(w.balance).toFixed(2)}</td>
                <td><span className={`chip ${w.role === "admin" ? "bg-ink text-paper" : w.role === "seller" ? "bg-lilac" : "bg-white"}`}>{ROLE_LABEL[w.role ?? "customer"]}</span></td>
                <td className="text-xs">{formatDateAr(w.updatedAt)}</td>
                <td>
                  <form action={setRoleAction} className="flex gap-1">
                    <input type="hidden" name="userId" value={w.userId} />
                    <select name="role" defaultValue={w.role ?? "customer"} className="field !py-1 text-xs">
                      <option value="customer">عميل</option><option value="seller">بائع</option><option value="admin">أدمن</option>
                    </select>
                    <SubmitButton className="btn btn-white btn-sm">حفظ</SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card mt-8 bg-white p-5">
        <h2 className="font-display text-2xl">سجل التدقيق (append-only)</h2>
        <ul className="mt-3 grid gap-1 text-sm font-bold">
          {audit.map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-paper px-3 py-2">
              <span>{a.action} <span className="text-muted">· {a.targetType} {a.targetId.slice(0, 8)}</span></span>
              <span className="text-xs text-muted">{formatDateAr(a.createdAt)}</span>
            </li>
          ))}
          {!audit.length ? <li className="font-bold text-muted">لا توجد عمليات مسجلة.</li> : null}
        </ul>
      </section>
    </main>
  );
}
