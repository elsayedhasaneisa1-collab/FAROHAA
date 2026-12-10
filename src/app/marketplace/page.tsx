import type { Metadata } from "next";
import Link from "next/link";
import { Search, SlidersHorizontal, Store } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { EmptyState, ProductCard } from "@/components/market/ui";
import { OCCASIONS } from "@/lib/gifts";
import { getActiveCategories, listPublicProducts } from "@/lib/market-queries";
import { parseMoneyToCents } from "@/lib/marketplace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "سوق الهدايا الرقمية",
  description: "استكشف هدايا رقمية تفاعلية من صنّاع مستقلين على فرحة ديجيتال، فلتر حسب المناسبة والسعر واشترِ وخصّص هديتك.",
  alternates: { canonical: "/marketplace" },
};

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

export default async function MarketplacePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const occasion = OCCASIONS.includes(one(sp.occasion)) ? one(sp.occasion) : "";
  const category = one(sp.category).slice(0, 40);
  const sort = one(sp.sort);
  const min = one(sp.min) ? parseMoneyToCents(one(sp.min)) : null;
  const max = one(sp.max) ? parseMoneyToCents(one(sp.max)) : null;

  const [items, categories] = await Promise.all([
    listPublicProducts({ q, occasion, category, sort, min, max }),
    getActiveCategories(),
  ]);

  return (
    <>
      <SiteHeader />
      <main className="page-enter mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <section className="card relative overflow-hidden bg-lilac p-6 sm:p-10">
          <span className="chip bg-white">سوق فرحة ✦ صنّاع مستقلين</span>
          <h1 className="mt-4 max-w-3xl font-display text-[clamp(2.4rem,7vw,4.6rem)] leading-[1.05]">هدايا رقمية من متاجر حقيقية</h1>
          <p className="mt-3 max-w-2xl text-lg font-bold text-ink-soft">اختار هدية من مصممين، خصّصها باسم حبيبك ورسالتك، وابعت لينك الفرحة في دقايق.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/sell" className="btn btn-ink"><Store className="size-4" /> افتح متجرك على فرحة</Link>
          </div>
        </section>

        <form className="card mt-8 grid gap-3 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_0.7fr_0.7fr_1fr_auto]" role="search">
          <label className="relative">
            <span className="sr-only">ابحث</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={q} placeholder="ابحث عن هدية أو متجر…" className="field ps-10" />
          </label>
          <select name="occasion" defaultValue={occasion} className="field" aria-label="المناسبة">
            <option value="">كل المناسبات</option>
            {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <select name="category" defaultValue={category} className="field" aria-label="التصنيف">
            <option value="">كل التصنيفات</option>
            {categories.map((c) => <option key={c.id} value={c.slug}>{c.icon} {c.nameAr}</option>)}
          </select>
          <input name="min" defaultValue={one(sp.min)} inputMode="decimal" placeholder="من ج.م" className="field" aria-label="أقل سعر" />
          <input name="max" defaultValue={one(sp.max)} inputMode="decimal" placeholder="إلى ج.م" className="field" aria-label="أعلى سعر" />
          <select name="sort" defaultValue={sort} className="field" aria-label="الترتيب">
            <option value="">الأحدث</option>
            <option value="best">الأكثر مبيعاً</option>
            <option value="rating">الأعلى تقييماً</option>
            <option value="price_asc">السعر: الأقل</option>
            <option value="price_desc">السعر: الأعلى</option>
          </select>
          <button className="btn btn-flame"><SlidersHorizontal className="size-4" /> فلترة</button>
        </form>

        <div className="mt-6 flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link key={c.id} href={`/marketplace?category=${c.slug}`} className={`chip transition hover:-translate-y-0.5 ${category === c.slug ? "bg-lime" : "bg-white"}`}>
              {c.icon} {c.nameAr}
            </Link>
          ))}
        </div>

        <p className="mt-6 font-bold text-ink-soft">{items.length} هدية</p>
        {items.length ? (
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((p) => <ProductCard key={p.slug} p={p} />)}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState title="مفيش هدايا مطابقة" hint="جرّب تغيّر الفلاتر، أو كن أول بائع يضيف هدية في هذا القسم." action={<Link href="/sell" className="btn btn-lime">ابدأ البيع</Link>} />
          </div>
        )}
      </main>
    </>
  );
}
