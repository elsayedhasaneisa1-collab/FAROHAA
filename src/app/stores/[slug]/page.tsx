import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Package } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { ProductCard } from "@/components/marketplace/product-card";
import { EmptyState, RatingLine } from "@/components/marketplace/ui";
import { getStoreBySlug, getCatalogProducts } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStoreBySlug(slug);
  if (!data) return { title: "المتجر غير موجود | فرحة ديجيتال" };
  return { title: `${data.store.name} | متاجر فرحة`, description: data.store.description.slice(0, 160) || data.store.tagline };
}

export default async function StorePage({ params }: Params) {
  const { slug } = await params;
  const data = await getStoreBySlug(slug);
  if (!data || !data.store.isActive || data.seller.status !== "approved") notFound();

  const { store, seller, category } = data;
  const products = await getCatalogProducts({ storeId: store.id, limit: 100 });

  return (
    <>
      <SiteHeader />
      <main className="w-full overflow-x-clip">
        {/* Store hero */}
        <section className="relative border-b-2 border-ink">
          <div className="h-44 w-full border-b-2 border-ink bg-lilac sm:h-56">
            {store.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.coverUrl} alt={`غلاف ${store.name}`} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-[radial-gradient(rgba(21,19,17,.14)_1px,transparent_1px)] bg-[size:20px_20px]" />
            )}
          </div>
          <div className="mx-auto max-w-7xl px-4 sm:px-5">
            <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:gap-6">
              <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-[1.75rem] border-2 border-ink bg-white shadow-hard sm:size-28">
                {store.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={store.logoUrl} alt={store.name} className="h-full w-full object-cover" />
                ) : <span className="text-5xl">🎁</span>}
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-[1.02]">{store.name}</h1>
                  <BadgeCheck className="size-7 fill-lime text-ink" aria-label="متجر معتمد" />
                </div>
                {store.tagline ? <p className="mt-1 text-lg font-bold text-ink-soft">{store.tagline}</p> : null}
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-bold text-ink-soft">
                  <RatingLine avg={store.ratingAvg} count={store.reviewsCount} />
                  <span className="inline-flex items-center gap-1"><Package className="size-4" /> {store.productsCount} منتج</span>
                  {category ? <span className="chip bg-white">{category.icon} {category.nameAr}</span> : null}
                </div>
              </div>
              <div className="pb-1">
                <Link href="/marketplace" className="btn btn-white btn-sm"><ArrowLeft className="size-4" /> كل السوق</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-5">
          {store.description ? (
            <div className="card mb-8 max-w-4xl p-6">
              <h2 className="font-display text-2xl">عن المتجر</h2>
              <p className="mt-2 whitespace-pre-line text-sm font-semibold leading-8 text-ink-soft">{store.description}</p>
            </div>
          ) : null}

          <h2 className="mb-5 font-display text-4xl">منتجات {store.name}</h2>
          {products.length === 0 ? (
            <EmptyState icon="🛍️" title="لا توجد منتجات منشورة بعد" hint="المتجر جديد والبائع يجهّز منتجاته. تصفّح بقية السوق ريثما يضيف المزيد." action={<Link href="/marketplace" className="btn btn-flame">تصفح السوق</Link>} />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((row) => <ProductCard key={row.product.id} row={row} />)}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
