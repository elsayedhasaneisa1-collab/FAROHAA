import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ExternalLink, LayoutDashboard, Package, ReceiptText, Settings, ShieldAlert, Ticket, Wallet } from "lucide-react";
import { SideNav } from "@/components/market/client";
import { Logo } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getSellerContextForUser } from "@/lib/marketplace";

export const metadata: Metadata = { title: "لوحة البائع", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SellerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/seller");
  const ctx = await getSellerContextForUser(user.id);
  if (!ctx) redirect("/sell");
  const suspended = ctx.seller.status !== "active" || ctx.store.status !== "active";

  const items = [
    { href: "/seller", label: "نظرة عامة", icon: <LayoutDashboard className="size-5" /> },
    { href: "/seller/products", label: "المنتجات", icon: <Package className="size-5" /> },
    { href: "/seller/orders", label: "الطلبات", icon: <ReceiptText className="size-5" /> },
    { href: "/seller/wallet", label: "الأرباح والسحب", icon: <Wallet className="size-5" /> },
    { href: "/seller/coupons", label: "الكوبونات", icon: <Ticket className="size-5" /> },
    { href: "/seller/store", label: "إعدادات المتجر", icon: <Settings className="size-5" /> },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-clip lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <aside className="flex w-full min-w-0 flex-col gap-5 border-b-2 border-ink bg-white p-4 sm:p-5 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-e-2">
        <Link href="/" className="inline-block"><Logo swing /></Link>
        <div className="rounded-2xl border-2 border-ink bg-lime p-3">
          <p className="text-xs font-bold text-ink-soft">متجرك</p>
          <p className="font-display text-xl leading-tight">{ctx.store.name}</p>
        </div>
        <SideNav items={items} />
        <div className="mt-auto grid gap-2">
          <Link href={`/stores/${ctx.store.slug}`} target="_blank" className="btn btn-white btn-sm"><ExternalLink className="size-4" /> صفحة المتجر</Link>
          <Link href="/dashboard" className="btn btn-white btn-sm">حسابي كمشتري</Link>
        </div>
      </aside>
      <main className="min-w-0 overflow-x-clip px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {suspended ? (
          <div className="card mb-6 flex items-start gap-3 bg-rose p-4 font-bold">
            <ShieldAlert className="size-6 shrink-0" />
            <p>متجرك موقوف من الإدارة{ctx.seller.suspendedReason ? `: ${ctx.seller.suspendedReason}` : "."} منتجاتك مخفية من السوق ولا يمكنك إجراء تعديلات حالياً.</p>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
