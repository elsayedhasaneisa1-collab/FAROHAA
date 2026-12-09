"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Gift, LayoutDashboard, LogOut, Plus } from "lucide-react";
import { logOutAction } from "@/app/actions";
import { InstallButton } from "@/components/pwa";
import { SoundToggle } from "@/components/sound-provider";
import { Logo } from "@/components/ui";

const NAV = [
  { href: "/dashboard", label: "نظرة عامة", icon: LayoutDashboard },
  { href: "/dashboard/gifts", label: "هداياي", icon: Gift },
  { href: "/dashboard/new", label: "اعمل هدية", icon: Plus },
];

export function DashboardNav({ userName, email }: { userName: string; email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await logOutAction();
    router.push("/");
    router.refresh();
  }

  return (
    <aside className="flex flex-col gap-6 border-b-2 border-ink bg-white p-5 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-e-2">
      <Link href="/dashboard" className="inline-block"><Logo swing /></Link>

      {/* Phones: three equal columns so the nav never slides sideways; desktop keeps the vertical list. */}
      <nav className="grid grid-cols-3 gap-2 lg:flex lg:flex-col">
        {NAV.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-2.5 text-center text-xs font-bold transition lg:flex-row lg:gap-3 lg:px-4 lg:py-3 lg:text-base ${
                active ? "border-ink bg-lime shadow-hard-sm" : "border-transparent hover:border-ink hover:bg-paper"
              }`}
            >
              <Icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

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
