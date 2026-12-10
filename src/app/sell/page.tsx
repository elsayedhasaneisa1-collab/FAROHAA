import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock, Percent, ShieldCheck, Store, Wallet, XCircle } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { ApplySellerForm } from "@/components/marketplace/seller-controls";
import { getActiveCategories } from "@/lib/marketplace/queries";
import { getSellerOnboarding } from "@/lib/marketplace/access";
import { formatDateTime } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "افتح متجرك وبِع هداياك الرقمية | فرحة ديجيتال",
  description: "انضم كسوق بائعين في فرحة ديجيتال: متجر مستقل، منتجات غير محدودة، عمولة شفافة، ومحفظة أرباح مع طلبات سحب.",
};

const BENEFITS = [
  { icon: Store, title: "متجر مستقل بهويتك", text: "اسم وشعار ووصف ورابط خاص /stores/your-store مع صفحة تعرض كل منتجاتك وتقييماتك." },
  { icon: Percent, title: "عمولة شفافة", text: "المالك يحدد نسبة المنصة العامة أو عمولة خاصة بك، وصافي ربحك يُحسب ويسجَّل على الخادم تلقائياً." },
  { icon: Wallet, title: "محفظة وأرباح وسحب", text: "أرباح معلقة عند تأكيد الدفع، تصبح متاحة بعد التسليم، ثم تطلب سحبها ويراجعها المالك يدوياً." },
  { icon: ShieldCheck, title: "مراجعة وحماية", text: "منتجاتك تُراجع قبل النشر، وبيانات بائع آخر لا يمكن لأي بائع الوصول إليها." },
];

export default async function SellPage() {
  const onboarding = await getSellerOnboarding();
  const categories = await getActiveCategories();

  if (onboarding.seller?.status === "approved") redirect("/seller");

  return (
    <>
      <SiteHeader />
      <main className="w-full overflow-x-clip">
        <section className="border-b-2 border-ink bg-lime">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-5 lg:py-20">
            <span className="chip bg-white"><Store className="size-4" /> برنامج شركاء فرحة</span>
            <h1 className="mt-5 max-w-3xl font-display text-[clamp(2.5rem,6vw,5.2rem)] leading-[1.03]">
              حوّل تصميماتك وهداياك الرقمية إلى <span className="squiggle">متجر حقيقي</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg font-semibold leading-9 text-ink-soft">
              أنشئ حساب بائع، قدّم طلب الانضمام، وبعد موافقة المالك يصبح متجرك مستقلاً وجاهزاً لعرض المنتجات واستقبال الطلبات ومتابعة الأرباح.
            </p>
            {!onboarding.user ? (
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup?next=/sell" className="btn btn-ink btn-lg">إنشاء حساب بائع</Link>
                <Link href="/login?next=/sell" className="btn btn-white btn-lg">لدي حساب — دخول</Link>
              </div>
            ) : null}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map((b) => (
              <div key={b.title} className="card tilt flex flex-col gap-3 p-6">
                <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-flame shadow-hard-sm"><b.icon className="size-6" /></span>
                <h2 className="font-display text-2xl leading-tight">{b.title}</h2>
                <p className="text-sm font-semibold leading-7 text-ink-soft">{b.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-5">
          {!onboarding.user ? (
            <div className="card grid place-items-center gap-4 p-10 text-center">
              <span className="grid size-20 place-items-center rounded-3xl border-2 border-ink bg-lilac shadow-hard"><Store className="size-10" /></span>
              <h2 className="font-display text-4xl">سجّل دخول أو أنشئ حساباً للمتابعة</h2>
              <p className="max-w-lg text-sm font-bold leading-7 text-ink-soft">طلب الانضمام يُربط بحسابك الحالي حتى تبقى كل هداياك وبياناتك محفوظة.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/signup?next=/sell" className="btn btn-flame btn-lg">حساب جديد</Link>
                <Link href="/login?next=/sell" className="btn btn-white btn-lg">تسجيل الدخول</Link>
              </div>
            </div>
          ) : onboarding.seller?.status === "suspended" ? (
            <div className="card border-flame p-8 text-center">
              <XCircle className="mx-auto size-12 text-flame" />
              <h2 className="mt-3 font-display text-4xl">متجرك موقوف حالياً</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm font-bold leading-7 text-ink-soft">
                السبب: {onboarding.seller.suspendedReason || "مخالفة لسياسات المنصة"}. تواصل مع إدارة فرحة لمراجعة الحالة.
              </p>
            </div>
          ) : onboarding.latestApplication?.status === "pending" ? (
            <div className="card p-8 sm:p-10">
              <div className="flex items-center gap-3">
                <span className="grid size-14 place-items-center rounded-2xl border-2 border-ink bg-lime shadow-hard-sm"><Clock className="size-7" /></span>
                <div>
                  <h2 className="font-display text-4xl">طلبك قيد المراجعة</h2>
                  <p className="text-sm font-bold text-ink-soft">قدّمت طلب الانضمام في {formatDateTime(onboarding.latestApplication.createdAt)}</p>
                </div>
              </div>
              <div className="mt-6 grid gap-3 rounded-2xl border-2 border-dashed border-ink/30 bg-paper p-5 text-sm font-bold">
                <p>اسم المتجر: <span className="text-ink">{onboarding.latestApplication.storeName}</span></p>
                <p>رقم التواصل: <span dir="ltr">{onboarding.latestApplication.phone}</span></p>
                {onboarding.latestApplication.storeDescription ? <p className="leading-7">الوصف: {onboarding.latestApplication.storeDescription}</p> : null}
              </div>
              <p className="mt-5 flex items-center gap-2 text-sm font-bold text-ink-soft">
                <CheckCircle2 className="size-5 text-flame" /> ستصلك صلاحية الدخول لمركز البائع فور موافقة المالك.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {onboarding.latestApplication?.status === "rejected" ? (
                <div className="rounded-3xl border-2 border-ink bg-peach p-6">
                  <h2 className="flex items-center gap-2 font-display text-3xl"><XCircle className="size-6" /> آخر طلب انضمام مرفوض</h2>
                  <p className="mt-2 text-sm font-bold leading-7">السبب: {onboarding.latestApplication.reviewNote || "لم يُذكر سبب"}. يمكنك تعديل البيانات وإعادة التقديم.</p>
                </div>
              ) : null}
              <ApplySellerForm categories={categories.map((c) => ({ id: c.id, nameAr: c.nameAr, icon: c.icon }))} />
            </div>
          )}
        </section>
      </main>
    </>
  );
}
