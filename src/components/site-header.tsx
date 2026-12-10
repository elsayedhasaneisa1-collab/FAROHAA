"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpLeft, Heart, X } from "lucide-react";
import { InstallButton } from "@/components/pwa";
import { SoundToggle } from "@/components/sound-provider";
import { Logo } from "@/components/ui";
import { NAV_LINKS } from "@/lib/nav";
import { playSound } from "@/lib/sound";


export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [seenPath, setSeenPath] = useState(pathname);

  // Close the drawer whenever navigation happens (state adjusted during render, no effect needed).
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle(next: boolean) {
    setOpen(next);
    playSound("whoosh");
  }

  return (
    <>
      <header className="sticky top-0 z-40 w-full max-w-full border-b-2 border-ink bg-paper/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <Link href="/" aria-label="فرحة ديجيتال، الصفحة الرئيسية" className="min-w-0 shrink">
            <Logo swing />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-bold lg:flex" aria-label="القائمة الرئيسية">
            {NAV_LINKS.slice(0, 4).map((link) => (
              <Link key={link.href} href={link.href} className="decoration-flame decoration-2 underline-offset-4 transition hover:-translate-y-0.5 hover:underline">
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <SoundToggle compact className="hidden size-10 place-items-center rounded-full border-2 border-ink bg-white shadow-hard-sm transition hover:-translate-y-0.5 sm:grid" />
            <Link href="/login" className="hidden px-2 text-sm font-bold md:inline-flex">دخول</Link>
            <Link href="/dashboard/new" className="btn btn-flame btn-sm hidden sm:inline-flex">
              اعمل هدية <ArrowLeft className="size-4" />
            </Link>
            <button
              type="button"
              data-sound="none"
              onClick={() => toggle(!open)}
              aria-expanded={open}
              aria-controls="site-drawer"
              aria-label={open ? "اقفل القائمة" : "افتح القائمة"}
              className={`burger flex size-11 flex-col items-center justify-center gap-[5px] rounded-full border-2 border-ink bg-white shadow-hard-sm transition hover:-translate-y-0.5 ${open ? "open" : ""}`}
            >
              <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div
        aria-hidden="true"
        onClick={() => toggle(false)}
        className={`fixed inset-0 z-[55] touch-none bg-ink/50 backdrop-blur-[3px] transition-opacity duration-500 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />

      <aside
        id="site-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="قائمة فرحة ديجيتال"
        inert={!open}
        className={`drawer fixed inset-y-0 left-0 z-[60] flex w-[min(86vw,400px)] flex-col overflow-x-hidden overflow-y-auto border-e-2 border-ink bg-paper shadow-[12px_0_0_#151311] ${open ? "open" : ""}`}
      >
        <div className="flex items-center justify-between border-b-2 border-ink px-5 py-3.5">
          <Logo swing={open} />
          <button
            type="button"
            data-sound="none"
            onClick={() => toggle(false)}
            aria-label="اقفل القائمة"
            className="grid size-11 place-items-center rounded-full border-2 border-ink bg-white shadow-hard-sm transition hover:rotate-90"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 px-5 py-6" aria-label="القائمة الجانبية">
          <span className="chip bg-lime">القائمة</span>
          <ul className="mt-5 space-y-2">
            {NAV_LINKS.map((link, index) => {
              const inner = (
                <span className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-4">
                    <span className="font-display text-sm text-muted">{String(index + 1).padStart(2, "0")}</span>
                    <span>
                      <span className="block font-display text-2xl leading-tight">{link.label}</span>
                      <span className="block text-xs font-semibold text-ink-soft">{link.hint}</span>
                    </span>
                  </span>
                  <ArrowUpLeft className="size-5 shrink-0" />
                </span>
              );
              const className = "drawer-link block rounded-2xl border-2 border-transparent px-4 py-3 hover:border-ink hover:bg-white";
              return (
                <li key={link.href} className={open ? "rise-in" : ""} style={{ animationDelay: `${120 + index * 70}ms` }}>
                  {link.href.startsWith("/#") ? (
                    <a href={link.href} onClick={() => toggle(false)} className={className}>{inner}</a>
                  ) : (
                    <Link href={link.href} className={className}>{inner}</Link>
                  )}
                </li>
              );
            })}
          </ul>

          <div className={`mt-8 space-y-3 border-t-2 border-dashed border-ink pt-6 ${open ? "rise-in" : ""}`} style={{ animationDelay: "420ms" }}>
            <Link href="/dashboard/new" className="btn btn-flame btn-lg w-full">اعمل هدية مجاناً <ArrowLeft className="size-5" /></Link>
            <Link href="/login" className="btn btn-white w-full">تسجيل الدخول</Link>
            <div className="flex flex-wrap gap-2 pt-1">
              <SoundToggle />
              <InstallButton />
            </div>
            <InstallButton showIosHint className="hidden" />
          </div>
        </nav>

        <div className="relative overflow-hidden border-t-2 border-ink bg-white px-5 py-4 text-xs font-bold text-ink-soft">
          <span className="absolute -bottom-10 -left-8 size-28 rounded-full border-2 border-ink bg-lime" />
          <span className="relative flex items-center gap-1.5">صُنعت بحب <Heart className="size-3.5 fill-flame" /> فرحة ديجيتال</span>
        </div>
      </aside>
    </>
  );
}
