import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { BadgeDollarSign, Clock, ShieldCheck, Store, Wallet } from "lucide-react";
import { db } from "@/db";
import { sellerApplications } from "@/db/schema";
import { SiteHeader } from "@/components/site-header";
import { SubmitButton } from "@/components/market/client";
import { Flash } from "@/components/market/ui";
import { applySellerAction } from "@/app/market-actions";
import { getCurrentUser } from "@/lib/auth";
import { bpsToPercent, formatDateAr, getMarketSettings, getSellerContextForUser } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "بيع هداياك الرقمية على فرحة",
  description: "افتح متجرك على فرحة ديجيتال وبيع قوالب وهدايا رقمية تفاعلية لآلاف العملاء.",
  alternates: { canonical: "/sell" },
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SellPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const [user, settings] = await Promise.all([getCurrentUser(), getMarketSettings()]);
  const sellerCtx = user ? await getSellerContextForUser(user.id) : null;
  const apps = user
    ? await db.select().from(sellerApplications).where(eq(sellerApplications.userId, user.id)).orderBy(desc(sellerApplications.createdAt)).limit(5)
    : [];
  const pending = apps.find((a) => a.status === "pending");
  const lastRejected = !pending ? apps.find((a) => a.status === "rejected") : undefined;

  const perks = [
    { icon: Store, title: "متجر مستقل", text: "صفحة باسمك وشعارك ووصفك وكل منتجاتك.", tone: "bg-lime" },
    { icon: BadgeDollarSign, title: `عمولة ${bpsToPercent(settings.defaultCommissionBps)} فقط`, text: "ربحك يتحسب تلقائياً مع كل عملية بيع.", tone: "bg-peach" },
    { icon: Wallet, title: "محفظة وسحب أرباح", text: "تابع أرباحك المعلقة والمتاحة واطلب السحب في أي وقت.", tone: "bg-sky" },
    { icon: ShieldCheck, title: "مراجعة وجودة", text: "كل متجر ومنتج بيتراجع قبل النشر لحماية المشترين.", tone: "bg-mint" },
  ];

  return (
    <>
      <SiteHeader />
      <main className="page-enter mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <Flash ok={sp.ok} err={sp.err} />
        <section className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="chip bg-lime">بيع معنا ✦ فرحة للصنّاع</span>
            <h1 className="mt-4 font-display text-[clamp(2.6rem,7vw,4.8rem)] leading-[1.05]">حوّل تصميماتك لهدايا بتتباع كل يوم</h1>
            <p className="mt-4 text-lg font-bold leading-8 text-ink-soft">
              ارفع هداياك الرقمية وقوالبك القابلة للتخصيص، حدّد السعر والعروض، وسيب الباقي علينا: الدفع، التسليم، والتقييمات.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {perks.map(({ icon: Icon, title, text, tone }) => (
                <div key={title} className={`card p-5 ${tone}`}>
                  <Icon className="size-7" />
                  <p className="mt-3 font-display text-2xl">{title}</p>
                  <p className="mt-1 font-bold text-ink-soft">{text}</p>
                </div>
              ))}
            </div>
            <div className="card mt-6 bg-white p-5 font-bold leading-8">
              مثال: هدية بسعر 200 ج.م وعمولة 15% ← نصيب المنصة 30 ج.م وصافي ربحك 170 ج.م.
            </div>
          </div>

          <div className="card self-start bg-white p-6 sm:p-8">
            {!user ? (
              <div className="text-center">
                <p className="font-display text-3xl">ابدأ بحساب على فرحة</p>
                <p className="mt-2 font-bold text-ink-soft">سجّل دخولك أو أنشئ حساباً ثم قدّم طلب الانضمام كبائع.</p>
                <div className="mt-6 grid gap-3">
                  <Link href="/signup?next=/sell" className="btn btn-flame btn-lg">إنشاء حساب</Link>
                  <Link href="/login?next=/sell" className="btn btn-white">تسجيل الدخول</Link>
                </div>
              </div>
            ) : sellerCtx ? (
              <div className="text-center">
                <p className="font-display text-3xl">متجرك «{sellerCtx.store.name}» جاهز 🎉</p>
                <p className="mt-2 font-bold text-ink-soft">{sellerCtx.seller.status === "active" ? "تقدر تدير منتجاتك وطلباتك وأرباحك من لوحة البائع." : "متجرك موقوف حالياً من الإدارة."}</p>
                <Link href="/seller" className="btn btn-ink btn-lg mt-6">لوحة البائع</Link>
              </div>
            ) : pending ? (
              <div className="text-center">
                <Clock className="mx-auto size-12 text-flame" />
                <p className="mt-3 font-display text-3xl">طلبك قيد المراجعة</p>
                <p className="mt-2 font-bold text-ink-soft">متجر «{pending.storeName}» — أُرسل {formatDateAr(pending.createdAt)}. سيتم تفعيل متجرك بعد موافقة المالك.</p>
              </div>
            ) : (
              <form action={applySellerAction} className="grid gap-4">
                <p className="font-display text-3xl">طلب الانضمام كبائع</p>
                {lastRejected ? (
                  <p className="rounded-2xl border-2 border-ink bg-rose p-3 text-sm font-bold">تم رفض طلبك السابق{lastRejected.reviewNote ? `: ${lastRejected.reviewNote}` : "."} يمكنك التقديم مرة أخرى.</p>
                ) : null}
                <div><label className="label" htmlFor="storeName">اسم المتجر</label><input id="storeName" name="storeName" required minLength={2} maxLength={60} className="field" placeholder="استوديو الفرحة" /></div>
                <div>
                  <label className="label" htmlFor="storeSlug">رابط المتجر (إنجليزي)</label>
                  <div className="flex items-center gap-2" dir="ltr"><span className="text-sm font-bold text-muted">/stores/</span><input id="storeSlug" name="storeSlug" required pattern="[a-z0-9-]{3,40}" className="field" placeholder="farha-studio" /></div>
                </div>
                <div><label className="label" htmlFor="phone">رقم الهاتف</label><input id="phone" name="phone" required dir="ltr" className="field" placeholder="+20 10 0000 0000" /></div>
                <div><label className="label" htmlFor="description">عن نشاطك ونوع الهدايا</label><textarea id="description" name="description" required minLength={20} rows={4} className="field" placeholder="بصمم هدايا رقمية لأعياد الميلاد والخطوبة…" /></div>
                <div><label className="label" htmlFor="portfolioUrl">رابط أعمالك (اختياري)</label><input id="portfolioUrl" name="portfolioUrl" type="url" dir="ltr" className="field" placeholder="https://behance.net/…" /></div>
                <SubmitButton className="btn btn-flame btn-lg">إرسال الطلب</SubmitButton>
              </form>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
