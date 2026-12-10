import Link from "next/link";
import { ArrowLeft, Store } from "lucide-react";
import type { getCatalogProducts } from "@/lib/marketplace/queries";
import { Price, RatingLine } from "@/components/marketplace/ui";

type CatalogRow = Awaited<ReturnType<typeof getCatalogProducts>>[number];

/** Server-rendered marketplace product card in the FARHA visual identity. */
export function ProductCard({ row }: { row: CatalogRow }) {
  const { product, store, category } = row;
  const cover = product.coverUrl || product.images[0] || "";
  const activeSale =
    product.discountPriceCents > 0 &&
    product.discountPriceCents < product.priceCents &&
    (!product.saleEndsAt || new Date(product.saleEndsAt).getTime() > Date.now());

  return (
    <article className="card tilt group flex h-full flex-col overflow-hidden !rounded-[1.5rem] p-0">
      <div className="relative aspect-[4/3] overflow-hidden border-b-2 border-ink bg-paper-2">
        <Link href={`/marketplace/product/${product.slug}`} aria-label={product.title} className="block h-full w-full">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt={product.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="grid h-full w-full place-items-center bg-[radial-gradient(rgba(21,19,17,.12)_1px,transparent_1px)] bg-[size:16px_16px] text-7xl transition duration-500 group-hover:scale-110">
              {category?.icon ?? "🎁"}
            </div>
          )}
        </Link>
        {activeSale ? <span className="chip absolute start-3 top-3 bg-flame">عرض خاص</span> : null}
        {category ? <span className="chip absolute bottom-3 start-3 bg-white/95">{category.icon} {category.nameAr}</span> : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4 sm:p-5">
        <Link
          href={`/stores/${store.slug}`}
          className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-ink-soft transition hover:text-flame"
        >
          <Store className="size-3.5 shrink-0" />
          <span className="truncate">{store.name}</span>
        </Link>

        <h3 className="min-w-0">
          <Link href={`/marketplace/product/${product.slug}`} className="line-clamp-2 font-display text-[1.55rem] leading-[1.15] transition hover:text-flame">
            {product.title}
          </Link>
        </h3>
        {product.subtitle ? <p className="line-clamp-2 text-sm font-semibold leading-6 text-ink-soft">{product.subtitle}</p> : null}

        <RatingLine avg={product.ratingAvg} count={product.reviewsCount} />

        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <Price cents={product.priceCents} discountCents={activeSale ? product.discountPriceCents : 0} />
          <Link
            href={`/marketplace/product/${product.slug}`}
            className="btn btn-ink btn-sm shrink-0"
            aria-label={`عرض وشراء ${product.title}`}
          >
            عرض <ArrowLeft className="size-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}
