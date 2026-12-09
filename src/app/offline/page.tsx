import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { OfflineActions } from "@/components/pwa";
import { Chip, Logo } from "@/components/ui";

export const metadata: Metadata = {
  title: "إنت أوفلاين",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col overflow-x-clip px-5 py-6">
      <Link href="/" aria-label="فرحة ديجيتال"><Logo swing /></Link>
      <div className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-2">
        <div className="order-2 lg:order-1">
          <div className="rise-in"><Chip tone="lilac"><WifiOff className="size-4" /> مفيش اتصال</Chip></div>
          <h1 className="rise-in mt-5 font-display text-[clamp(2.8rem,6vw,5rem)] leading-[1.02]" style={{ animationDelay: "90ms" }}>
            الفرحة مستنيّة<br />النت يرجع.
          </h1>
          <p className="rise-in mt-5 max-w-md text-lg leading-9 text-ink-soft" style={{ animationDelay: "180ms" }}>
            واضح إنك أوفلاين دلوقتي. أول ما الاتصال يرجع هنرجّعك تلقائياً لمكانك.
          </p>
          <div className="rise-in mt-8" style={{ animationDelay: "260ms" }}>
            <OfflineActions />
          </div>
        </div>
        <div className="order-1 mx-auto w-full max-w-md lg:order-2">
          <div className="rise-in relative -rotate-2 overflow-hidden rounded-[2.5rem] border-2 border-ink bg-white shadow-hard-lg">
            <Image src="/images/offline.png" alt="هدية نعسانة تحت سحابة وكابل مفصول" width={1000} height={1000} priority className="block h-auto w-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
