import { Star } from "lucide-react";
import { getSellerContext } from "@/lib/marketplace/access";
import { getSellerReviews } from "@/lib/marketplace/queries";
import { PageHeader } from "@/components/marketplace/seller-ui";
import { Stars } from "@/components/marketplace/ui";
import { ReviewReplyForm } from "@/components/marketplace/seller-controls";
import { formatDateTime } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function SellerReviewsPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const reviews = await getSellerReviews(ctx.seller.id);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader eyebrow="ثقة العملاء" title="تقييمات ومراجعات العملاء" description="التقييمات موثّقة بمشتريات مدفوعة ومؤكدة. ردّ على عملائك لبناء الثقة وتحسين سمعة متجرك." />

      {reviews.length === 0 ? (
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <Star className="size-12 text-lilac" />
          <h2 className="font-display text-3xl">لا تقييمات بعد</h2>
          <p className="max-w-md text-sm font-bold leading-7 text-ink-soft">بعد تأكيد المالك للدفع وتسليم المنتج سيتمكن المشتري من تقييم تجربته هنا.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {reviews.map(({ review, userName, productTitle, productSlug }) => (
            <li key={review.id} className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-2xl leading-tight">{review.title || productTitle}</p>
                  <p className="mt-0.5 text-xs font-bold text-muted">
                    {userName} · على <a href={`/marketplace/product/${productSlug}`} className="text-flame hover:underline">{productTitle}</a> · {formatDateTime(review.createdAt)}
                  </p>
                </div>
                <Stars rating={review.rating} size={18} />
              </div>
              {review.comment ? <p className="mt-3 whitespace-pre-line text-sm font-semibold leading-8 text-ink-soft">{review.comment}</p> : null}
              {review.sellerReply ? (
                <div className="mt-3 rounded-2xl border-2 border-ink bg-paper p-4">
                  <p className="text-xs font-black text-flame">ردك:</p>
                  <p className="mt-1 whitespace-pre-line text-sm font-semibold leading-7">{review.sellerReply}</p>
                </div>
              ) : null}
              <ReviewReplyForm reviewId={review.id} existing={review.sellerReply} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
