import Link from "next/link";
import { ArrowLeft, Sparkles, Store } from "lucide-react";
import { getActiveCategories, getCatalogProducts } from "@/lib/marketplace/queries";
import { ProductCard } from "@/components/marketplace/product-card";

// Home-page marketplace section — additive section that keeps the existing
// FARHA landing intact and routes visitors into the multi-vendor marketplace.
export async function MarketplaceStrip() {
  const [rows, categories] = await Promise.all([getCatalogProducts({ limit: 8 }), getActiveCategories()]);

  return (
    <section className="border-b-2 border-ink bg-paper">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-5 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="chip bg-flame"><Sparkles className="size-4" /> جديد — سوق فرحة متعدد البائعين</span>
            <h2 className="mt-4 font-display text-[clamp(2.2rem,5vw,4rem)] leading-[1.05]">
              هدايا رقمية جاهزة للتخصيص من <span className="squiggle">بائعين مستقلين</span>
            </h2>
            <p className="mt-3 max-w-2xl text-base font-semibold leading-8 text-ink-soft">
              تصفّح المنتجات حسب المناسبة والسعر، زر متاجر البائعين، عاين الهدية، واشترِ بطلب حقيقي مع متابعة الدفع والتسليم والتقييم.
            </p>
          </div>
          <Link href="/marketplace" className="btn btn-ink btn-lg shrink-0">
            ادخل السوق <ArrowLeft className="size-5" />
          </Link>
        </div>

        {categories.length > 0 ? (
          <div className="mt-7 flex flex-wrap gap-2">
            {categories.slice(0, 8).map((c) => (
              <Link key={c.id} href={`/marketplace?category=${c.slug}`} className="chip bg-white !px-4 !py-2 !text-sm transition hover:-translate-y-0.5 hover:bg-lime">
                {c.icon} {c.nameAr}
              </Link>
            ))}
          </div>
        ) : null}

        {rows.length > 0 ? (
          <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {rows.map((row) => (
              <ProductCard key={row.product.id} row={row} />
            ))}
          </div>
        ) : (
          <div className="mt-9 grid gap-5 md:grid-cols-2">
            <div className="card flex flex-col items-start gap-3 bg-lime p-8">
              <Store className="size-9" />
              <h3 className="font-display text-3xl">كن أول بائع في السوق</h3>
              <p className="text-sm font-bold leading-7 text-ink-soft">أنشئ متجرك المستقل، ارفع هداياك وتصميماتك، وحدد أسعارك وعروضك — والمنصة تدير العمولات والمدفوعات والسحوبات.</p>
              <Link href="/sell" className="btn btn-ink mt-2">قدّم طلب انضمام</Link>
            </div>
            <div className="card flex flex-col items-start gap-3 bg-lilac p-8">
              <Sparkles className="size-9" />
              <h3 className="font-display text-3xl">أو اصنع هديتك المجانية بنفسك</h3>
              <p className="text-sm font-bold leading-7 text-ink-soft">منشئ الهدايا التفاعلي الحالي متاح مجاناً بالكامل: قوالب، تأثيرات، جدولة، وردود فعل.</p>
              <Link href="/dashboard/new" className="btn btn-white mt-2">افتح منشئ الهدايا</Link>
            </div>
          </div>
        )}

        {rows.length > 0 ? (
          <div className="mt-9 text-center">
            <Link href="/marketplace" className="btn btn-flame btn-lg">عرض كل منتجات السوق <ArrowLeft className="size-5" /></Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
