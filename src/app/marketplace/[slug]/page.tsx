import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { CalendarClock, Check, Download, PlayCircle, Store } from "lucide-react";
import { db } from "@/db";
import { productCategories, productReviews, products, sellers, stores, users } from "@/db/schema";
import { SiteHeader } from "@/components/site-header";
import { BuyBox } from "@/components/market/client";
import { BuyWithWallet } from "@/components/wallet/buy-with-wallet";
import { getWalletSummary } from "@/lib/wallet";
import { Flash, ProductCard, Stars } from "@/components/market/ui";
import { getCurrentUser } from "@/lib/auth";
import { listPublicProducts, publicProductWhere } from "@/lib/market-queries";
import { effectivePriceCents, formatDateAr, formatMoney, isSaleActive } from "@/lib/marketplace";
import { getTemplate } from "@/lib/templates";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

async function load(slug: string) {
  const [row] = await db
    .select({ product: products, store: stores, seller: sellers, category: productCategories })
    .from(products)
    .innerJoin(stores, eq(stores.id, products.storeId))
    .innerJoin(sellers, eq(sellers.id, products.sellerId))
    .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
    .where(and(eq(products.slug, slug.slice(0, 80)), publicProductWhere()))
    .limit(1);
  return row ?? null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const row = await load((await params).slug);
  if (!row) return { title: "هدية غير متاحة" };
  return { title: row.product.title, description: row.product.description.slice(0, 160), openGraph: { images: row.product.images[0] ? [row.product.images[0]] : undefined } };
}

function embedUrl(url: string): string | null {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

export default async function ProductPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { slug } = await params;
  const sp = await searchParams;
  const row = await load(slug);
  if (!row) notFound();
  const { product: p, store, seller, category } = row;
  const user = await getCurrentUser();

  const [reviews, more, wallet] = await Promise.all([
    db
      .select({ id: productReviews.id, rating: productReviews.rating, comment: productReviews.comment, createdAt: productReviews.createdAt, name: users.name })
      .from(productReviews)
      .innerJoin(users, eq(users.id, productReviews.userId))
      .where(and(eq(productReviews.productId, p.id), eq(productReviews.isVisible, true)))
      .orderBy(desc(productReviews.createdAt))
      .limit(30),
    listPublicProducts({ storeId: store.id, limit: 5 }),
    user ? getWalletSummary(user.id) : Promise.resolve({ balance: 0, version: 0 }),
  ]);

  const price = effectivePriceCents(p);
  const onSale = isSaleActive(p);
  const video = p.previewVideoUrl ? embedUrl(p.previewVideoUrl) : null;
  const template = getTemplate(p.baseTemplate);
  const back = `/marketplace/${p.slug}`;
  const isOwnProduct = Boolean(user && seller.userId === user.id);
  const idempotencyKey = randomUUID();

  return (
    <>
      <SiteHeader />
      <main className="page-enter mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <Flash ok={sp.ok} err={sp.err} />
        <nav className="mb-5 text-sm font-bold text-ink-soft">
          <Link href="/marketplace" className="hover:underline">السوق</Link> ‹ {category ? <Link href={`/marketplace?category=${category.slug}`} className="hover:underline">{category.nameAr}</Link> : p.occasion} ‹ <span className="text-ink">{p.title}</span>
        </nav>
        <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
          <section className="min-w-0 space-y-4">
            <div className="card overflow-hidden bg-paper-2 gift-card-pattern">
              {p.images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.images[0]} alt={p.title} className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="grid aspect-[4/3] place-items-center text-8xl">{template.emoji}</div>
              )}
            </div>
            {p.images.length > 1 ? (
              <div className="grid grid-cols-4 gap-3">
                {p.images.slice(1).map((src) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="card overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                  </a>
                ))}
              </div>
            ) : null}
            {p.previewVideoUrl ? (
              <div className="card overflow-hidden bg-ink">
                <p className="flex items-center gap-2 border-b-2 border-ink bg-lime px-4 py-2 font-bold"><PlayCircle className="size-5" /> فيديو المعاينة</p>
                {video ? (
                  <iframe src={video} title="معاينة الهدية" className="aspect-video w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                ) : (
                  <video src={p.previewVideoUrl} controls preload="metadata" className="aspect-video w-full" />
                )}
              </div>
            ) : null}
            <div className="card bg-white p-6">
              <h2 className="font-display text-3xl">عن الهدية</h2>
              <p className="mt-3 whitespace-pre-line text-lg leading-8 text-ink-soft">{p.description}</p>
              {p.features.length ? (
                <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 font-bold"><Check className="mt-1 size-4 shrink-0 text-flame" /> {f}</li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-5 rounded-2xl border-2 border-dashed border-ink bg-paper p-4 font-bold">
                {template.emoji} مبنية على القالب التفاعلي «{template.name}» — بعد الشراء تكتب اسم المستلم ورسالتك ويتولد لك رابط هدية جاهز للمشاركة.
              </p>
              {p.designFiles.length ? (
                <p className="mt-3 flex items-center gap-2 text-sm font-bold text-ink-soft"><Download className="size-4" /> تتضمن {p.designFiles.length} ملف تصميم قابل للتحميل بعد الشراء.</p>
              ) : null}
            </div>
            <div className="card bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-3xl">آراء المشترين</h2>
                <Stars avgX100={p.ratingAvg} count={p.ratingCount} size="lg" />
              </div>
              {reviews.length ? (
                <ul className="mt-4 grid gap-3">
                  {reviews.map((r) => (
                    <li key={r.id} className="rounded-2xl border-2 border-ink bg-paper p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold">{r.name}</p>
                        <Stars avgX100={r.rating * 100} count={0} />
                      </div>
                      {r.comment ? <p className="mt-2 leading-7 text-ink-soft">{r.comment}</p> : null}
                      <p className="mt-1 text-xs text-muted">{formatDateAr(r.createdAt)} · شراء موثّق</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 font-bold text-muted">لسه مفيش تقييمات — التقييم متاح للمشترين فقط بعد الشراء.</p>
              )}
            </div>
          </section>

          <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="card bg-white p-6">
              <span className="chip bg-peach">{p.occasion}</span>
              <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] leading-tight">{p.title}</h1>
              <div className="mt-2"><Stars avgX100={p.ratingAvg} count={p.ratingCount} /></div>
              <p className="mt-4 font-display text-4xl tabular-nums">
                {price === 0 ? "مجاناً" : formatMoney(price, p.currency)}
                {onSale ? <span className="ms-3 text-xl text-muted line-through">{formatMoney(p.priceCents, p.currency)}</span> : null}
              </p>
              {onSale && p.saleEndsAt ? (
                <p className="mt-2 flex items-center gap-2 text-sm font-bold text-flame"><CalendarClock className="size-4" /> العرض ينتهي {formatDateAr(p.saleEndsAt)}</p>
              ) : null}
              <p className="mt-1 text-sm font-bold text-muted">{p.salesCount} عملية شراء</p>
              {price > 0 ? (
                <>
                  <div className="mt-5">
                    <BuyWithWallet
                      productId={p.id}
                      slug={p.slug}
                      priceLabel={formatMoney(price, p.currency)}
                      balance={wallet.balance}
                      isLoggedIn={Boolean(user)}
                      isOwnProduct={isOwnProduct}
                      idempotencyKey={idempotencyKey}
                    />
                  </div>
                  <details className="mt-4 rounded-2xl border-2 border-dashed border-ink bg-paper p-3">
                    <summary className="cursor-pointer text-sm font-bold">أو ادفع بتحويل يدوي (يراجعه المالك)</summary>
                    <div className="mt-3">
                      <BuyBox
                        productId={p.id}
                        priceLabel={formatMoney(price, p.currency)}
                        isLoggedIn={Boolean(user)}
                        back={back}
                        disabled={isOwnProduct ? "هذا منتج من متجرك." : undefined}
                      />
                    </div>
                  </details>
                </>
              ) : (
                <div className="mt-5">
                  <BuyBox
                    productId={p.id}
                    priceLabel="مجاناً"
                    isLoggedIn={Boolean(user)}
                    back={back}
                    disabled={isOwnProduct ? "هذا منتج من متجرك." : undefined}
                  />
                </div>
              )}
            </div>
            <Link href={`/stores/${store.slug}`} className="card tilt flex items-center gap-4 bg-mint p-4">
              {store.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={store.logoUrl} alt="" className="size-14 rounded-2xl border-2 border-ink object-cover" />
              ) : (
                <span className="grid size-14 place-items-center rounded-2xl border-2 border-ink bg-white"><Store className="size-6" /></span>
              )}
              <span className="min-w-0">
                <span className="block font-display text-2xl">{store.name}</span>
                <Stars avgX100={store.ratingAvg} count={store.ratingCount} />
              </span>
            </Link>
          </aside>
        </div>

        {more.filter((m) => m.slug !== p.slug).length ? (
          <section className="mt-12">
            <h2 className="font-display text-3xl">المزيد من {store.name}</h2>
            <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {more.filter((m) => m.slug !== p.slug).slice(0, 4).map((m) => <ProductCard key={m.slug} p={m} />)}
            </div>
          </section>
        ) : null}
      </main>
    </>
  );
}
