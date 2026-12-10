import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getSellerContext } from "@/lib/marketplace/access";
import { SellerNav } from "@/components/marketplace/seller-nav";

export const metadata: Metadata = {
  title: "مركز البائع | فرحة ديجيتال",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function SellerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <main className="grid min-h-screen place-items-center bg-paper px-5 text-center">
        <div className="card max-w-md p-8">
          <ShieldAlert className="mx-auto size-12 text-flame" />
          <h1 className="mt-4 font-display text-4xl">لازم تسجّل دخول كبائع</h1>
          <p className="mt-2 font-bold text-ink-soft">مركز البائع محمي على السيرفر، وكل بائع يرى بيانات متجره فقط.</p>
          <Link href="/login?next=/seller" className="btn btn-flame btn-lg mt-7">تسجيل الدخول</Link>
        </div>
      </main>
    );
  }

  const ctx = await getSellerContext();
  if (!ctx) {
    return (
      <main className="grid min-h-screen w-full place-items-center bg-paper px-5 py-14">
        <div className="card max-w-lg p-9 text-center">
          <span className="mx-auto grid size-20 place-items-center rounded-3xl border-2 border-ink bg-lime shadow-hard">
            <ShieldAlert className="size-10" />
          </span>
          <h1 className="mt-6 font-display text-4xl">مركز البائع غير متاح لحسابك</h1>
          <p className="mt-3 text-base font-bold leading-8 text-ink-soft">
            إما أن طلب انضمامك ما زال قيد المراجعة، أو أن متجرك موقوف. قدّم طلب انضمام أو تابع حالتك من صفحة البائعين.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/sell" className="btn btn-flame btn-lg">صفحة الانضمام للبائعين</Link>
            <Link href="/" className="btn btn-white btn-lg">الرئيسية</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
      <SellerNav sellerName={ctx.seller.displayName} storeSlug={ctx.store.slug} />
      <main className="min-w-0 overflow-x-clip px-4 py-7 sm:px-6 lg:px-9 lg:py-9">{children}</main>
    </div>
  );
}
