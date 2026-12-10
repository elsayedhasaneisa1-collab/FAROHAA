import type { ReactNode } from "react";
import { Star } from "lucide-react";
import { formatEgp } from "@/lib/marketplace/format";

// Shared presentational primitives that reuse the FARHA design language
// (ink borders, hard shadows, rounded cards, flame/lime accents).

export function Stars({ rating = 0, size = 16, className = "" }: { rating?: number; size?: number; className?: string }) {
  const value = Math.max(0, Math.min(5, rating));
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} dir="ltr" aria-label={`التقييم ${value.toFixed(1)} من 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          style={{ width: size, height: size }}
          className={i <= Math.round(value) ? "fill-flame text-flame" : "text-ink/25"}
        />
      ))}
    </span>
  );
}

export function RatingLine({ avg, count, size = 14 }: { avg: number; count?: number; size?: number }) {
  const value = (Number(avg ?? 0) || 0) / 100;
  if (!count) return <span className="text-xs font-bold text-muted">لا تقييمات بعد</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm font-bold">
      <Stars rating={value} size={size} />
      <span className="tabular-nums">{value.toFixed(1)}</span>
      <span className="text-xs font-semibold text-muted">({count} تقييم)</span>
    </span>
  );
}

const TONES: Record<string, string> = {
  gray: "bg-paper-2",
  green: "bg-mint",
  red: "bg-peach",
  yellow: "bg-lime",
  blue: "bg-sky",
  purple: "bg-lilac",
  flame: "bg-flame",
  ink: "bg-ink text-paper",
};

export function Pill({ tone = "gray", children, className = "" }: { tone?: keyof typeof TONES | string; children: ReactNode; className?: string }) {
  return <span className={`chip ${TONES[tone] ?? TONES.gray} ${className}`}>{children}</span>;
}

export function productStatusTone(status: string): string {
  switch (status) {
    case "approved":
      return "green";
    case "pending":
      return "yellow";
    case "rejected":
      return "red";
    case "archived":
    case "draft":
    default:
      return "gray";
  }
}

export function sellerStatusTone(status: string): string {
  switch (status) {
    case "approved":
      return "green";
    case "pending":
      return "yellow";
    case "suspended":
      return "red";
    case "rejected":
      return "red";
    default:
      return "gray";
  }
}

export function orderStatusTone(status: string): string {
  switch (status) {
    case "paid":
      return "green";
    case "pending":
      return "yellow";
    case "cancelled":
    case "failed":
    case "refunded":
      return "red";
    default:
      return "gray";
  }
}

export function withdrawalStatusTone(status: string): string {
  switch (status) {
    case "paid":
      return "green";
    case "pending":
      return "yellow";
    case "rejected":
      return "red";
    default:
      return "gray";
  }
}

export function Price({
  cents,
  discountCents = 0,
  className = "",
  large = false,
}: {
  cents: number;
  discountCents?: number;
  className?: string;
  large?: boolean;
}) {
  const hasDiscount = discountCents > 0 && discountCents < cents;
  const current = hasDiscount ? discountCents : cents;
  const percent = hasDiscount ? Math.round(((cents - discountCents) / cents) * 100) : 0;
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 ${className}`}>
      <span className={`font-display leading-none text-ink tabular-nums ${large ? "text-4xl" : "text-2xl"}`}>{formatEgp(current)}</span>
      {hasDiscount ? (
        <>
          <span className="text-sm font-bold text-muted line-through tabular-nums">{formatEgp(cents)}</span>
          <Pill tone="flame">-{percent}%</Pill>
        </>
      ) : null}
    </span>
  );
}

export function EmptyState({ icon = "🎁", title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="card grid place-items-center gap-3 p-10 text-center">
      <span className="grid size-20 place-items-center rounded-3xl border-2 border-ink bg-paper text-5xl shadow-hard-sm">{icon}</span>
      <h3 className="font-display text-3xl leading-tight">{title}</h3>
      {hint ? <p className="max-w-md text-sm font-semibold leading-7 text-ink-soft">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <span className="chip bg-lime mb-3">{eyebrow}</span> : null}
        <h1 className="font-display text-[clamp(2rem,4.5vw,3.4rem)] leading-[1.05]">{title}</h1>
        {description ? <p className="mt-3 max-w-2xl text-base font-semibold leading-8 text-ink-soft">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 rounded-xl border-2 border-ink bg-peach px-3 py-2 text-sm font-bold text-ink">
      {message}
    </p>
  );
}
