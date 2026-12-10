import Link from "next/link";
import { CheckCircle2, Star, Store, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

export function Flash({ ok, err }: { ok?: string | string[]; err?: string | string[] }) {
  const okMsg = Array.isArray(ok) ? ok[0] : ok;
  const errMsg = Array.isArray(err) ? err[0] : err;
  if (!okMsg && !errMsg) return null;
  return (
    <div role="status" className={`card mb-6 flex items-start gap-3 p-4 font-bold ${errMsg ? "bg-rose" : "bg-mint"}`}>
      {errMsg ? <TriangleAlert className="mt-0.5 size-5 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-5 shrink-0" />}
      <p className="leading-7">{errMsg || okMsg}</p>
    </div>
  );
}

export function Stars({ avgX100, count, size = "sm" }: { avgX100: number; count: number; size?: "sm" | "lg" }) {
  const avg = avgX100 / 100;
  return (
    <span className={`inline-flex items-center gap-1 font-bold ${size === "lg" ? "text-base" : "text-sm"}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size === "lg" ? "size-5" : "size-4"} ${i <= Math.round(avg) ? "fill-flame text-ink" : "text-muted"}`} />
      ))}
      <span className="ms-1 tabular-nums text-ink-soft">{count ? `${avg.toFixed(1)} (${count})` : avgX100 ? "" : "بدون تقييم"}</span>
    </span>
  );
}

export function StatusChip({ label, tone }: { label: string; tone: string }) {
  return <span className={`chip ${tone}`}>{label}</span>;
}

export function PageTitle({ kicker, title, children }: { kicker?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {kicker ? <span className="chip bg-lime">{kicker}</span> : null}
        <h1 className="mt-3 font-display text-[clamp(2.2rem,6vw,3.6rem)] leading-tight">{title}</h1>
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export type ProductCardData = {
  slug: string;
  title: string;
  image: string | null;
  priceLabel: string;
  originalLabel: string | null;
  occasion: string;
  storeName: string;
  storeSlug: string;
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
};

export function ProductCard({ p }: { p: ProductCardData }) {
  return (
    <article className="card tilt flex min-w-0 flex-col overflow-hidden bg-white">
      <Link href={`/marketplace/${p.slug}`} className="relative block aspect-[4/3] border-b-2 border-ink bg-paper-2 gift-card-pattern">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image} alt={p.title} className="size-full object-cover" loading="lazy" />
        ) : (
          <span className="grid size-full place-items-center text-6xl">🎁</span>
        )}
        {p.originalLabel ? <span className="chip absolute start-3 top-3 bg-flame">عرض</span> : null}
        <span className="chip absolute end-3 top-3 bg-white">{p.occasion}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/marketplace/${p.slug}`} className="font-display text-2xl leading-tight hover:text-flame">{p.title}</Link>
        <Link href={`/stores/${p.storeSlug}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-soft hover:underline">
          <Store className="size-4" /> {p.storeName}
        </Link>
        <Stars avgX100={p.ratingAvg} count={p.ratingCount} />
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <p className="font-display text-2xl tabular-nums">
            {p.priceLabel}
            {p.originalLabel ? <span className="ms-2 text-base text-muted line-through">{p.originalLabel}</span> : null}
          </p>
          <span className="text-xs font-bold text-muted">{p.salesCount} مبيعات</span>
        </div>
      </div>
    </article>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="card grid place-items-center gap-3 bg-white p-10 text-center">
      <span className="text-5xl">🎁</span>
      <p className="font-display text-3xl">{title}</p>
      {hint ? <p className="max-w-md font-bold text-ink-soft">{hint}</p> : null}
      {action}
    </div>
  );
}
