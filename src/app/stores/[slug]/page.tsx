import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { Calendar, Package, Store } from "lucide-react";
import { db } from "@/db";
import { productReviews, products, sellers, stores, users } from "@/db/schema";
import { SiteHeader } from "@/components/site-header";
import { EmptyState, ProductCard, Stars } from "@/components/market/ui";
import { listPublicProducts } from "@/lib/market-queries";
import { formatDateAr } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type Params = Promise<{ slug: string }>;

async function loadStore(slug: string) {
  const [row] = await db
    .select({ store: stores, seller: sellers })
    .from(stores)
    .innerJoin(sellers, eq(sellers.id, stores.sellerId))
    .where(and(eq(stores.slug, slug.slice(0, 60)), eq(stores.status, "active"), eq(sellers.status, "active")))
    .limit(1);
  return row ?? null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const row = await loadStore((await params).slug);
  return row ? { title: `متجر ${row.store.name}`, description: row.store.description.slice(0, 160) } : { title: "متجر غير متاح" };
}

export default async function StorePage({ params }: { params: Params }) {
  const row = await loadStore((await params).slug);
  if (!row) notFound();
  const { store } = row;
  const [items, reviews] = await Promise.all([
    listPublicProducts({ storeId: store.id, limit: 100 }),
    db
      .select({ id: productReviews.id, rating: productReviews.rating, comment: productReviews.comment, createdAt: productReviews.createdAt, name: users.name, product: products.title })
      .from(productReviews)
      .innerJoin(users, eq(users.id, productReviews.userId))
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(and(eq(productReviews.storeId, store.id), eq(productReviews.isVisible, true)))
      .orderBy(desc(productReviews.createdAt))
      .limit(12),
  ]);
  const totalSales = items.reduce((s, i) => s + i.salesCount, 0);

  return (
    <>
      <SiteHeader />
      <main className="page-enter mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <section className="card overflow-hidden bg-white">
          <div className="h-40 border-b-2 border-ink bg-peach gift-card-pattern sm:h-56" style={store.bannerUrl ? { backgroundImage: `url(${store.bannerUrl})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
          <div className="flex flex-wrap items-end gap-5 p-6">
            {store.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.logoUrl} alt={store.name} className="-mt-16 size-28 rounded-3xl border-2 border-ink bg-white object-cover shadow-hard" />
            ) : (
              <span className="-mt-16 grid size-28 place-items-center rounded-3xl border-2 border-ink bg-lime shadow-hard"><Store className="size-12" /></span>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[clamp(2.2rem,6vw,3.6rem)] leading-tight">{store.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-sm font-bold text-ink-soft">
                <Stars avgX100={store.ratingAvg} count={store.ratingCount} />
                <span className="inline-flex items-center gap-1"><Package className="size-4" /> {items.length} منتج · {totalSales} مبيعات</span>
                <span className="inline-flex items-center gap-1"><Calendar className="size-4" /> منذ {formatDateAr(store.createdAt).split("،")[0]}</span>
              </div>
            </div>
          </div>
          {store.description ? <p className="whitespace-pre-line px-6 pb-6 text-lg leading-8 text-ink-soft">{store.description}</p> : null}
        </section>

        <h2 className="mt-10 font-display text-3xl">منتجات المتجر</h2>
        {items.length ? (
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((p) => <ProductCard key={p.slug} p={p} />)}
          </div>
        ) : (
          <div className="mt-4"><EmptyState title="لا توجد منتجات منشورة بعد" /></div>
        )}

        {reviews.length ? (
          <section className="mt-10">
            <h2 className="font-display text-3xl">تقييمات العملاء</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => (
                <div key={r.id} className="card bg-white p-4">
                  <div className="flex items-center justify-between gap-2"><p className="font-bold">{r.name}</p><Stars avgX100={r.rating * 100} count={0} /></div>
                  <p className="mt-1 text-xs font-bold text-muted">{r.product}</p>
                  {r.comment ? <p className="mt-2 leading-7 text-ink-soft">{r.comment}</p> : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </>
  );
}
