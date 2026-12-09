import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Compass, Gift } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Chip } from "@/components/ui";

export const metadata: Metadata = {
  title: "الصفحة مش موجودة",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid min-h-[calc(100vh-70px)] w-full max-w-6xl items-center gap-10 overflow-x-clip px-5 py-14 lg:grid-cols-2">
        <div className="order-2 lg:order-1">
          <div className="rise-in"><Chip tone="flame"><Compass className="size-4" /> خطأ 404</Chip></div>
          <h1 className="rise-in mt-5 font-display text-[clamp(2.8rem,6vw,5.2rem)] leading-[1.02]" style={{ animationDelay: "90ms" }}>
            الهدية دي<br />اتلفّت غلط.
          </h1>
          <p className="rise-in mt-5 max-w-md text-lg leading-9 text-ink-soft" style={{ animationDelay: "180ms" }}>
            الصفحة اللي بتدوّر عليها مش موجودة. يمكن الرابط اتكتب غلط، أو الهدية اتمسحت من صاحبها.
          </p>
          <div className="rise-in mt-8 flex flex-wrap gap-3" style={{ animationDelay: "260ms" }}>
            <Link href="/" className="btn btn-ink btn-lg">ارجع للرئيسية <ArrowLeft className="size-5" /></Link>
            <Link href="/dashboard/new" className="btn btn-flame btn-lg"><Gift className="size-5" /> اعمل هدية جديدة</Link>
          </div>
        </div>
        <div className="order-1 mx-auto w-full max-w-md lg:order-2">
          <div className="rise-in relative rotate-2 overflow-hidden rounded-[2.5rem] border-2 border-ink bg-white shadow-hard-lg transition duration-500 hover:rotate-0">
            <Image src="/images/404.png" alt="هدية تايهة عند لافتة طريق وعلامة استفهام" width={1000} height={1000} priority className="block h-auto w-full" />
            <span className="absolute start-5 top-5 rounded-full border-2 border-ink bg-lime px-4 py-1 font-display text-2xl shadow-hard-sm">404</span>
          </div>
        </div>
      </main>
    </>
  );
}
