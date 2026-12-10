"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Gift, LayoutDashboard, LogOut, Plus, ShieldCheck, ShoppingBag, Store } from "lucide-react";
import { logOutAction } from "@/app/actions";
import { InstallButton } from "@/components/pwa";
import { SoundToggle } from "@/components/sound-provider";
import { Logo } from "@/components/ui";

const NAV = [
  { href: "/dashboard", label: "نظرة عامة", icon: LayoutDashboard },
  { href: "/dashboard/gifts", label: "هداياي", icon: Gift },
  { href: "/dashboard/new", label: "اعمل هدية", icon: Plus },
  { href: "/marketplace", label: "سوق الهدايا", icon: Store },
  { href: "/account/purchases", label: "مشترياتي", icon: ShoppingBag },
];

export function DashboardNav({ userName, email, isOwner = false, isSeller = false }: { userName: string; email: string; isOwner?: boolean; isSeller?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await logOutAction();
    router.push("/");
    router.refresh();
  }

  return (
    <aside className="flex w-full min-w-0 flex-col gap-5 border-b-2 border-ink bg-white p-4 sm:gap-6 sm:p-5 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-e-2">
      <Link href="/dashboard" className="inline-block"><Logo swing /></Link>

      <nav className="flex max-w-full gap-2 overflow-x-auto overscroll-x-contain pb-1 lg:flex-col lg:overflow-visible">
        {NAV.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-3 rounded-2xl border-2 px-4 py-3 font-bold transition ${
                active ? "border-ink bg-lime shadow-hard-sm" : "border-transparent hover:border-ink hover:bg-paper"
              }`}
            >
              <Icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {isSeller ? (
        <Link href="/seller" className="flex shrink-0 items-center gap-3 rounded-2xl border-2 border-ink bg-lime px-4 py-3 font-bold transition hover:-translate-y-0.5" title="مركز البائع">
          <Store className="size-5" />
          <span>مركز البائع / أرباحي</span>
        </Link>
      ) : (
        <Link href="/sell" className="flex shrink-0 items-center gap-3 rounded-2xl border-2 border-dashed border-ink/50 px-4 py-3 font-bold transition hover:border-ink hover:bg-paper" title="افتح متجرك">
          <Store className="size-5" />
          <span>افتح متجرك كبائع</span>
        </Link>
      )}

      {isOwner ? (
        <>
          <Link href="/owner/marketplace" className="flex shrink-0 items-center gap-3 rounded-2xl border-2 border-ink bg-flame px-4 py-3 font-bold transition hover:-translate-y-0.5" title="لوحة السوق">
            <ShoppingBag className="size-5" />
            <span>لوحة السوق (بائعون/طلبات)</span>
          </Link>
          <Link href="/owner" className="flex shrink-0 items-center gap-3 rounded-2xl border-2 border-ink bg-ink px-4 py-3 font-bold text-paper transition hover:-translate-y-0.5" title="لوحة المالك">
            <ShieldCheck className="size-5 text-lime" />
            <span>لوحة المالك</span>
          </Link>
        </>
      ) : null}

      <div className="hidden rounded-2xl border-2 border-ink bg-paper p-4 lg:mt-auto lg:block">
        <p className="font-display text-xl leading-tight">{userName}</p>
        <p dir="ltr" className="mt-1 truncate text-sm text-muted">{email}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <SoundToggle />
        <InstallButton />
      </div>

      <button type="button" onClick={handleLogout} className="btn btn-white btn-sm w-full">
        <LogOut className="size-4" />
        تسجيل الخروج
      </button>
    </aside>
  );
}
