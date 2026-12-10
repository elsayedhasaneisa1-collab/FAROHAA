"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LogOut,
  Package,
  ShoppingCart,
  Star,
  Store,
  TicketPercent,
  Wallet,
} from "lucide-react";
import { Logo } from "@/components/ui";
import { logOutAction } from "@/app/actions";

const NAV = [
  { href: "/seller", label: "نظرة عامة", icon: LayoutDashboard, exact: true },
  { href: "/seller/products", label: "المنتجات", icon: Package },
  { href: "/seller/orders", label: "الطلبات", icon: ShoppingCart },
  { href: "/seller/wallet", label: "الأرباح والمحفظة", icon: Wallet },
  { href: "/seller/coupons", label: "كوبونات المتجر", icon: TicketPercent },
  { href: "/seller/reviews", label: "التقييمات", icon: Star },
  { href: "/seller/store", label: "إعدادات المتجر", icon: Store },
];

export function SellerNav({ sellerName, storeSlug }: { sellerName: string; storeSlug: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await logOutAction();
    router.push("/");
    router.refresh();
  }

  return (
    <aside className="flex w-full min-w-0 flex-col gap-5 border-b-2 border-ink bg-white p-4 sm:p-5 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-e-2">
      <Link href="/seller" className="inline-block"><Logo swing /></Link>

      <nav className="flex max-w-full gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible" aria-label="قائمة البائع">
        {NAV.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-sm font-black transition ${
                active ? "border-ink bg-lime shadow-hard-sm" : "border-transparent hover:border-ink hover:bg-paper"
              }`}
            >
              <Icon className="size-5 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <Link href={`/stores/${storeSlug}`} target="_blank" className="btn btn-white btn-sm w-full">
        <Store className="size-4" /> معاينة متجري
      </Link>

      <div className="hidden rounded-2xl border-2 border-ink bg-paper p-4 lg:mt-auto lg:block">
        <p className="truncate font-display text-xl leading-tight">{sellerName}</p>
        <p className="mt-1 text-xs font-bold text-muted">حساب بائع معتمد</p>
      </div>

      <button type="button" onClick={logout} className="btn btn-white btn-sm w-full">
        <LogOut className="size-4" /> تسجيل الخروج
      </button>
    </aside>
  );
}
