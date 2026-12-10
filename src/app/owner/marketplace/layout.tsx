import type { ReactNode } from "react";
import Link from "next/link";
import { LayoutGrid, Package, ShieldCheck, Store, TicketPercent, Users } from "lucide-react";

export const dynamic = "force-dynamic";

const TABS = [
  { href: "/owner/marketplace", label: "نظرة مالية", icon: LayoutGrid, exact: true },
  { href: "/owner/marketplace/sellers", label: "البائعون والطلبات", icon: Users },
  { href: "/owner/marketplace/catalog", label: "المنتجات", icon: Package },
  { href: "/owner/marketplace/coupons", label: "الكوبونات", icon: TicketPercent },
];

export default function OwnerMarketplaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-paper">
      <div className="border-b-2 border-ink bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
          <span className="grid size-11 place-items-center rounded-2xl border-2 border-ink bg-flame shadow-hard-sm">
            <ShieldCheck className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-3xl leading-none">لوحة السوق متعدد البائعين</h1>
            <p className="mt-1 text-xs font-bold text-ink-soft">تحكم كامل في البائعين والمنتجات والمدفوعات والعمولات والسحوبات والكوبونات</p>
          </div>
          <Link href="/owner" className="btn btn-white btn-sm ms-auto">
            <Store className="size-4" /> لوحة فرحة الأساسية
          </Link>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 sm:px-5" aria-label="أقسام لوحة السوق">
          {TABS.map((tab) => (
            <Link key={tab.href} href={tab.href} className="chip shrink-0 !px-4 !py-2 !text-sm transition hover:-translate-y-0.5 hover:bg-lime">
              <tab.icon className="size-4" /> {tab.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-5">{children}</div>
    </div>
  );
}
