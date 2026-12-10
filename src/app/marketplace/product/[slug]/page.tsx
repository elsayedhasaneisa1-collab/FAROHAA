import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, CheckCircle2, MessageSquareQuote, Store } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { PurchasePanel } from "@/components/marketplace/buyer-controls";
import { Price, RatingLine, Stars } from "@/components/marketplace/ui";
import { getProductBySlug, getProductReviews } from "@/lib/marketplace/queries";
import { getCurrentUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductBySlug(slug);
  if (!data) return { title: "المنتج غير موجود | فرحة ديجيتال" };
  return {
    title: `${data.product.title} | سوق فرحة`,
    description: (data.product.subtitle || data.product.description).slice(0, 160),
  };
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params;
  const [data, user] = await Promise.all([getProductBySlug(slug), getCurrentUser()]);
  if (!data || data.product.status !== "approved" || !data.product.isActive || data.seller.status !== "approved" || !data.store.isActive) {
    notFound();
  }

  const { product, store, seller, category } = data;
  const reviews = await getProductReviews(product.id);
  const images = product.images.length ? product.images : product.coverUrl ? [product.coverUrl] : [];
  const activeSale =
    product.discountPriceCents > 0 &&
    product.discountPriceCents < product.priceCents &&
    (!product.saleEndsAt || new Date(product.saleEndsAt).getTime() > Date.now());

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description || product.subtitle,
    image: images,
    brand: { "@type": "Brand", name: store.name },
    aggregateRating: product.reviewsCount
      ? { "@type": "AggregateRating", ratingValue: (product.ratingAvg / 100).toFixed(1), reviewCount: product.reviewsCount }
      : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: product.currency || "EGP",
      price: ((activeSale ? product.discountPriceCents : product.priceCents) / 100).toFixed(2),
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <>
      <SiteHeader />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <main className="w-full overflow-x-clip">
        <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-5">
          {/* Breadcrumb */}
          <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink-soft" aria-label="مسار التنقل">
            <Link href="/" className="hover:text-flame">الرئيسية</Link>
            <span>/</span>
            <Link href="/marketplace" className="hover:text-flame">السوق</Link>
            {category ? (<><span>/</span><Link href={`/marketplace?category=${category.slug}`} className="hover:text-flame">{category.nameAr}</Link></>) : null}
            <span>/</span>
            <span className="max-w-[220px] truncate text-ink">{product.title}</span>
          </nav>

          <div className="grid gap-8 lg:grid-cols-2">
            {/* Gallery / preview */}
            <div className="flex min-w-0 flex-col gap-4">
              <div className="card overflow-hidden !rounded-[2rem] p-0">
                {images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={images[0]} alt={product.title} className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="grid aspect-[4/3] w-full place-items-center bg-paper text-[9rem]">{category?.icon ?? "🎁"}</div>
                )}
              </div>
              {images.length > 1 ? (
                <div className="grid grid-cols-4 gap-3">
                  {images.slice(1, 5).map((img, i) => (
                    <div key={`${img}-${i}`} className="overflow-hidden rounded-2xl border-2 border-ink shadow-hard-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt={`${product.title} ${i + 2}`} loading="lazy" className="aspect-square w-full object-cover" />
                    </div>
                  ))}
                </div>
              ) : null}
              {product.previewVideoUrl ? (
                <div className="card overflow-hidden !rounded-[1.5rem] p-0">
                  {/youtube\.com|youtu\.be/.test(product.previewVideoUrl) ? (
                    <iframe
                      className="aspect-video w-full"
                      src={product.previewVideoUrl.replace("watch?v=", "embed/").replace("youtu.be/", "youtube.com/embed/")}
                      title={`فيديو معاينة ${product.title}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video controls src={product.previewVideoUrl} className="aspect-video w-full bg-ink" />
                  )}
                </div>
              ) : null}
            </div>

            {/* Info + purchase */}
            <div className="flex min-w-0 flex-col gap-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {category ? <span className="chip bg-lilac">{category.icon} {category.nameAr}</span> : null}
                  {activeSale ? <span className="chip bg-flame">عرض لفترة محدودة</span> : null}
                </div>
                <h1 className="mt-3 font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-[1.06]">{product.title}</h1>
                {product.subtitle ? <p className="mt-3 text-lg font-semibold leading-8 text-ink-soft">{product.subtitle}</p> : null}
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <RatingLine avg={product.ratingAvg} count={product.reviewsCount} size={18} />
                  <Link href={`/stores/${store.slug}`} className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-3 py-1.5 text-sm font-bold shadow-hard-sm transition hover:-translate-y-0.5">
                    {store.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={store.logoUrl} alt={store.name} className="size-6 rounded-full border border-ink object-cover" />
                    ) : <Store className="size-4" />}
                    {store.name}
                  </Link>
                </div>
              </div>

              <Price cents={product.priceCents} discountCents={activeSale ? product.discountPriceCents : 0} large />

              {product.features.length > 0 ? (
                <ul className="grid gap-2 rounded-3xl border-2 border-ink bg-white p-5 shadow-hard-sm sm:grid-cols-2">
                  {product.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm font-bold leading-6">
                      <Check className="mt-0.5 size-4 shrink-0 text-flame" /> {feature}
                    </li>
                  ))}
                </ul>
              ) : null}

              <PurchasePanel
                product={{
                  id: product.id,
                  slug: product.slug,
                  title: product.title,
                  priceCents: product.priceCents,
                  discountPriceCents: activeSale ? product.discountPriceCents : 0,
                  saleEndsAt: product.saleEndsAt ? new Date(product.saleEndsAt).toISOString() : null,
                  customizableDesigns: product.customizableDesigns,
                  hasPreviewTemplate: Boolean(product.previewTemplateId),
                  authed: Boolean(user),
                  defaultName: user?.name ?? "",
                }}
              />
            </div>
          </div>

          {/* Description + reviews */}
          <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <section className="card p-6 sm:p-9">
              <h2 className="font-display text-4xl">تفاصيل الهدية</h2>
              <div className="mt-4 whitespace-pre-line text-base font-semibold leading-9 text-ink-soft">
                {product.description || "لا يوجد وصف تفصيلي بعد."}
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/marketplace" className="btn btn-white"><ArrowLeft className="size-4" /> العودة للسوق</Link>
                <Link href={`/stores/${store.slug}`} className="btn btn-ink">منتجات المتجر الأخرى</Link>
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <div className="card p-6">
                <h2 className="flex items-center gap-2 font-display text-3xl"><MessageSquareQuote className="size-6" /> تقييمات العملاء</h2>
                {reviews.length === 0 ? (
                  <p className="mt-4 rounded-2xl border-2 border-dashed border-ink/30 bg-paper p-5 text-sm font-bold leading-7 text-ink-soft">
                    لا تقييمات بعد. أول عملية شراء مؤكدة من المالك تتيح للمشتري إضافة تقييم موثّق.
                  </p>
                ) : (
                  <ul className="mt-4 flex flex-col gap-4">
                    {reviews.map(({ review, userName }) => (
                      <li key={review.id} className="rounded-2xl border-2 border-ink/15 bg-paper p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display text-xl">{review.title || userName}</p>
                          <Stars rating={review.rating} size={14} />
                        </div>
                        <p className="mt-1 text-xs font-bold text-muted">{userName} · {formatDateTime(review.createdAt)}</p>
                        {review.comment ? <p className="mt-2 text-sm font-semibold leading-7 text-ink-soft">{review.comment}</p> : null}
                        {review.sellerReply ? (
                          <div className="mt-3 rounded-2xl border-2 border-ink bg-white p-3">
                            <p className="flex items-center gap-1.5 text-xs font-black"><Store className="size-3.5 text-flame" /> رد المتجر:</p>
                            <p className="mt-1 text-sm font-semibold leading-7">{review.sellerReply}</p>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="card flex items-start gap-3 !rounded-[1.5rem] bg-lime p-5">
                <CheckCircle2 className="mt-0.5 size-6 shrink-0" />
                <p className="text-sm font-bold leading-7">
                  عملية الشراء تتم عبر طلب حقيقي داخل المنصة، ويدفع العميل بتحويل يدوي يراجعه المالك. عمولة المنصة وأرباح البائع تُحسب على الخادم تلقائياً عند تأكيد الدفع.
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
