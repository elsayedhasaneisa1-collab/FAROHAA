import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Home, ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "لوحة المالك",
  robots: { index: false, follow: false },
};

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <main className="grid min-h-screen place-items-center bg-paper px-5 text-center">
        <div className="card max-w-md p-8">
          <ShieldAlert className="mx-auto size-12 text-flame" />
          <h1 className="mt-4 font-display text-4xl">لازم تسجّل دخول</h1>
          <p className="mt-2 font-bold text-ink-soft">لوحة المالك محمية بصلاحيات على السيرفر.</p>
          <Link href="/login?next=/owner" className="btn btn-flame btn-lg mt-7">تسجيل الدخول</Link>
        </div>
      </main>
    );
  }

  if (!user.isActive || (user.role !== "owner" && user.role !== "admin")) {
    return (
      <main className="grid min-h-screen w-full overflow-x-clip bg-paper px-5 py-14">
        <div className="card mx-auto grid max-w-lg place-items-center p-9 text-center">
          <span className="grid size-20 place-items-center rounded-3xl border-2 border-ink bg-flame text-white shadow-hard">
            <ShieldAlert className="size-10" />
          </span>
          <h1 className="mt-6 font-display text-[clamp(2.2rem,7vw,3.6rem)] leading-tight">منطقة المالك فقط</h1>
          <p className="mt-3 text-lg font-bold leading-8 text-ink-soft">
            حسابك الحالي <span className="chip bg-paper-2">{user.role}</span> لا يملك صلاحية الوصول لهذه اللوحة أو تنفيذ وظائفها.
            الحماية مطبقة على السيرفر وليست إخفاءً للواجهة فقط.
          </p>
          <Link href="/" className="btn btn-ink btn-lg mt-8">
            <Home className="size-5" /> الرجوع للرئيسية
          </Link>
        </div>
      </main>
    );
  }

  return <div className="min-h-screen w-full overflow-x-clip bg-paper">{children}</div>;
}
