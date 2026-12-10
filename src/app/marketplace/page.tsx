import type { Metadata } from "next";
import Link from "next/link";
import { Search, SlidersHorizontal, Store as StoreIcon, TrendingUp } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { ProductCard } from "@/components/marketplace/product-card";
import { EmptyState } from "@/components/marketplace/ui";
import { getActiveCategories, getCatalogProducts } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "سوق الهدايا الرقمية | فرحة ديجيتال",
  description: "اكتشف واشترِ هدايا رقمية تفاعلية من بائعين موثوقين: تصاميم قابلة للتخصيص، قوالب معاينة، وأسعار وخصومات حقيقية.",
};

type SearchParams = Record<string, string | string[] | undefined>;
const asString = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] ?? "" : value ?? "");

const SORT_LABELS: Record<string, string> = {
  newest: "الأحدث",
  popular: "الأكثر مبيعاً",
  price_asc: "السعر: من الأقل",
  price_desc: "السعر: من الأعلى",
  rating: "الأعلى تقييماً",
};

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = asString(sp.q);
  const category = asString(sp.category);
  const minPrice = asString(sp.minPrice);
  const maxPrice = asString(sp.maxPrice);
  const sort = asString(sp.sort) || "newest";

  const minCents = minPrice ? Math.round(Number(minPrice) * 100) : undefined;
  const maxCents = maxPrice ? Math.round(Number(maxPrice) * 100) : undefined;

  const [categories, rows] = await Promise.all([
    getActiveCategories(),
    getCatalogProducts({ q, category, minCents, maxCents, sort: sort as "newest" }),
  ]);

  function chipHref(next: { category?: string }) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (next.category) params.set("category", next.category);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (sort !== "newest") params.set("sort", sort);
    const qs = params.toString();
    return `/marketplace${qs ? `?${qs}` : ""}`;
  }

  return (
    <>
      <SiteHeader />
      <main className="w-full overflow-x-clip">
        {/* Hero / search */}
        <section className="border-b-2 border-ink bg-ink text-paper">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-5 lg:py-16">
            <span className="chip bg-lime text-ink"><StoreIcon className="size-4" /> سوق فرحة للهدايا الرقمية</span>
            <h1 className="mt-5 max-w-3xl font-display text-[clamp(2.4rem,6vw,5rem)] leading-[1.04]">
              هدايا رقمية <span className="squiggle text-lime">بتتخصّص على ذوقك</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-9 text-paper/75">
              تصفّح منتجات البائعين المستقلين، عاين الهدية قبل الشراء، اكتب رسالتك واختر التصميم — والبائع يجهّزها لك ويسلّمها رقمياً.
            </p>
            <form action="/marketplace" method="get" className="mt-8 flex max-w-2xl flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
                <input
                  name="q"
                  defaultValue={q}
                  className="field !rounded-full !py-4 !ps-12 text-base"
                  placeholder="ابحث عن هدية، مناسبة، أو متجر..."
                  aria-label="بحث في السوق"
                />
              </div>
              <button type="submit" className="btn btn-flame btn-lg">ابحث</button>
            </form>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/sell" className="btn btn-lime btn-sm"><TrendingUp className="size-4" /> هل أنت بائع؟ افتح متجرك</Link>
              <Link href="/dashboard/new" className="btn btn-white btn-sm">أو اصنع هديتك بنفسك مجاناً</Link>
            </div>
          </div>
        </section>

        {/* Category chips */}
        <div className="border-b-2 border-ink bg-lime/40">
          <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-3 sm:px-5">
            <Link href={chipHref({ category: "" })} className={`chip shrink-0 !px-4 !py-2 !text-sm transition ${!category ? "bg-ink text-paper" : "bg-white hover:-translate-y-0.5"}`}>
              🎁 كل المناسبات
            </Link>
            {categories.map((c) => (
              <Link
                key={c.id}
                href={chipHref({ category: c.slug })}
                className={`chip shrink-0 !px-4 !py-2 !text-sm transition ${category === c.slug ? "bg-ink text-paper" : "bg-white hover:-translate-y-0.5"}`}
              >
                {c.icon} {c.nameAr}
              </Link>
            ))}
          </div>
        </div>

        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-5">
          <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
            {/* Filters */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <form action="/marketplace" method="get" className="card flex flex-col gap-4 p-5">
                <input type="hidden" name="q" value={q} />
                <input type="hidden" name="category" value={category} />
                <div className="flex items-center gap-2 font-display text-2xl">
                  <SlidersHorizontal className="size-5" /> تصفية النتائج
                </div>
                <div>
                  <label className="label" htmlFor="sort">ترتيب حسب</label>
                  <select id="sort" name="sort" className="field" defaultValue={sort}>
                    {Object.entries(SORT_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label" htmlFor="minPrice">من سعر</label>
                    <input id="minPrice" name="minPrice" type="number" min="0" className="field" dir="ltr" defaultValue={minPrice} placeholder="0" />
                  </div>
                  <div>
                    <label className="label" htmlFor="maxPrice">إلى سعر</label>
                    <input id="maxPrice" name="maxPrice" type="number" min="0" className="field" dir="ltr" defaultValue={maxPrice} placeholder="1000" />
                  </div>
                </div>
                <button type="submit" className="btn btn-ink w-full">تطبيق التصفية</button>
                <Link href="/marketplace" className="btn btn-white w-full">مسح الكل</Link>
              </form>
            </aside>

            {/* Grid */}
            <div className="min-w-0">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-bold text-ink-soft">
                  {rows.length} منتج{rows.length === 1 ? "" : rows.length === 2 ? "ان" : "ا"}
                  {q ? ` عن “${q}”` : ""}
                </p>
              </div>
              {rows.length === 0 ? (
                <EmptyState
                  icon="🔍"
                  title="ما لقينا منتجات مطابقة"
                  hint="جرّب توسيع نطاق السعر أو البحث بكلمة أخرى، أو تصفّح كل المناسبات. السوق جديد والبائعون يضيفون منتجاتهم تباعاً."
                  action={<Link href="/marketplace" className="btn btn-flame">عرض كل المنتجات</Link>}
                />
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {rows.map((row) => (
                    <ProductCard key={row.product.id} row={row} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
