import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { DashboardNav } from "@/components/dashboard-nav";
import { getSellerContextForUser } from "@/lib/marketplace";

export const metadata: Metadata = {
  title: "لوحة الفرحة",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  // Page-level guards can retain the requested destination (including a template
  // selection) when redirecting to auth, instead of losing query parameters here.
  if (!user) return <main className="min-h-screen w-full overflow-x-clip">{children}</main>;

  const sellerCtx = await getSellerContextForUser(user.id);

  return (
    <div className="min-h-screen w-full overflow-x-clip lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <DashboardNav userName={user.name} email={user.email} isOwner={user.role === "owner" || user.role === "admin"} isSeller={Boolean(sellerCtx)} />
      <main className="min-w-0 overflow-x-clip px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}
