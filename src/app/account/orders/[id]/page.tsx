import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, Clock, Download, FileText, PackageCheck, ReceiptText, Store } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { ProofUploader, ReviewForm } from "@/components/marketplace/buyer-controls";
import { Pill, orderStatusTone } from "@/components/marketplace/ui";
import { getCurrentUser } from "@/lib/auth";
import { getMarketplaceOrderForUser } from "@/lib/marketplace/queries";
import { getMarketplaceSettings } from "@/lib/marketplace/access";
import { DELIVERY_STATUS_LABEL, formatDateTime, formatEgp, ORDER_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تفاصيل الطلب | فرحة ديجيتال", robots: { index: false, follow: false } };

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> };

export default async function OrderDetailPage({ params, searchParams }: Params) {
  const { id } = await params;
  const { created } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/account/orders/${id}`);

  const data = await getMarketplaceOrderForUser(id, user.id);
  if (!data) notFound();
  const { order, items, reviews } = data;
  const settings = await getMarketplaceSettings();
  const reviewByItem = new Map(reviews.map((r) => [r.orderItemId, r]));

  const steps = [
    { key: "created", label: "تم إنشاء الطلب", done: true, icon: ReceiptText },
    { key: "proof", label: "إرسال إيصال الدفع", done: Boolean(order.paymentProofUrl), icon: FileText },
    { key: "paid", label: "تأكيد المالك للدفع", done: order.status === "paid", icon: CheckCircle2 },
    { key: "delivered", label: "تسليم الهدية", done: items.every((i) => i.deliveryStatus === "delivered") && items.length > 0, icon: PackageCheck },
  ];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-5">
        <Link href="/account/purchases" className="mb-5 inline-flex items-center gap-1.5 text-sm font-black text-ink-soft transition hover:text-flame">
          <ArrowRight className="size-4" /> كل طلباتي
        </Link>

        {created ? (
          <div className="mb-5 flex items-center gap-3 rounded-3xl border-2 border-ink bg-mint p-5 shadow-hard-sm">
            <CheckCircle2 className="size-7 shrink-0" />
            <div>
              <p className="font-display text-2xl">تم إنشاء طلبك بنجاح!</p>
              <p className="text-sm font-bold text-ink-soft">رقم الطلب <span dir="ltr" className="font-black">{order.orderNumber}</span> — حوّل المبلغ وارفع الإيصال بالأسفل، وسيؤكد المالك الدفع يدوياً.</p>
            </div>
          </div>
        ) : null}

        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[clamp(2rem,4.5vw,3.4rem)] leading-[1.05]" dir="ltr">{order.orderNumber}</h1>
            <p className="mt-1 text-sm font-bold text-muted">أُنشئ في {formatDateTime(order.createdAt)}</p>
          </div>
          <Pill tone={orderStatusTone(order.status)} className="!text-sm !px-4 !py-2">{ORDER_STATUS_LABEL[order.status] ?? order.status}</Pill>
        </div>

        {/* Steps */}
        <ol className="card mb-6 grid gap-3 p-5 sm:grid-cols-4 sm:p-6">
          {steps.map((step, i) => (
            <li key={step.key} className="flex items-center gap-3">
              <span className={`grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-ink shadow-hard-sm ${step.done ? "bg-lime" : "bg-paper-2 text-muted"}`}>
                <step.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-black text-muted">الخطوة {i + 1}</p>
                <p className={`truncate text-sm font-black ${step.done ? "" : "text-muted"}`}>{step.label}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          {/* Items + reviews */}
          <div className="flex min-w-0 flex-col gap-5">
            {items.map((item) => {
              const review = reviewByItem.get(item.id);
              const customization = (item.customization ?? {}) as Record<string, string>;
              const design = (item.designSelection ?? {}) as { designName?: string };
              return (
                <div key={item.id} className="card overflow-hidden !rounded-[1.75rem]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink bg-paper px-5 py-4">
                    <div className="min-w-0">
                      {item.productSlug ? (
                        <Link href={`/marketplace/product/${item.productSlug}`} className="font-display text-2xl leading-tight hover:text-flame">{item.title}</Link>
                      ) : <h2 className="font-display text-2xl">{item.title}</h2>}
                      <p className="mt-0.5 text-xs font-bold text-muted">الكمية {item.quantity} · سعر الوحدة {formatEgp(item.unitPriceCents)}</p>
                    </div>
                    <Pill tone={item.deliveryStatus === "delivered" ? "green" : order.status === "paid" ? "yellow" : "gray"}>
                      {DELIVERY_STATUS_LABEL[item.deliveryStatus] ?? item.deliveryStatus}
                    </Pill>
                  </div>

                  <div className="flex flex-col gap-4 p-5">
                    <div className="grid gap-2 rounded-2xl bg-paper p-4 text-sm font-semibold leading-7">
                      <p className="font-black">تفاصيل التخصيص:</p>
                      {customization.recipientName ? <p>🎁 المُهدى إليه: {customization.recipientName}</p> : null}
                      {customization.senderName ? <p>💌 المُرسِل: {customization.senderName}</p> : null}
                      {customization.message ? <p className="whitespace-pre-line">📝 الرسالة: {customization.message}</p> : null}
                      {customization.buyerNote ? <p>📌 ملاحظة: {customization.buyerNote}</p> : null}
                      {design.designName ? <p>🎨 التصميم المختار: {design.designName}</p> : null}
                    </div>

                    {item.deliveryStatus === "delivered" ? (
                      <div className="rounded-2xl border-2 border-ink bg-mint p-4">
                        <p className="flex items-center gap-2 font-black"><PackageCheck className="size-5" /> تم تسليم طلبك الرقمي</p>
                        {item.deliveryNote ? <p className="mt-2 whitespace-pre-line text-sm font-semibold leading-7">{item.deliveryNote}</p> : null}
                        {item.giftToken ? (
                          <Link href={item.giftToken.startsWith("http") ? item.giftToken : `/g/${item.giftToken}`} className="btn btn-ink btn-sm mt-3">
                            <Download className="size-4" /> افتح الهدية / رابط التسليم
                          </Link>
                        ) : null}
                      </div>
                    ) : order.status === "paid" ? (
                      <p className="flex items-center gap-2 rounded-2xl bg-lime/50 p-4 text-sm font-black"><Clock className="size-5" /> الدفع مؤكد — البائع يجهّز طلبك الآن.</p>
                    ) : (
                      <p className="flex items-center gap-2 rounded-2xl bg-paper p-4 text-sm font-bold text-ink-soft"><Clock className="size-5" /> بانتظار تأكيد المالك للدفع قبل بدء التجهيز.</p>
                    )}

                    {order.status === "paid" && item.productId && !review ? (
                      <ReviewForm orderItemId={item.id} productSlug={item.productSlug} />
                    ) : review ? (
                      <div className="rounded-2xl border-2 border-ink/15 bg-paper p-4 text-sm font-bold">
                        ✅ قيّمت هذا المنتج بـ {review.rating}/5 {review.comment ? `— “${review.comment}”` : ""}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {/* Order summary */}
            <div className="card p-5 sm:p-6">
              <h2 className="font-display text-2xl">ملخص الحساب</h2>
              <dl className="mt-3 flex flex-col gap-2 text-sm font-bold">
                <div className="flex justify-between"><dt className="text-ink-soft">المجموع الفرعي</dt><dd className="tabular-nums">{formatEgp(order.subtotalCents)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-soft">الخصم {order.couponCode ? `(${order.couponCode})` : ""}</dt><dd className="tabular-nums text-flame">- {formatEgp(order.discountCents)}</dd></div>
                <div className="flex justify-between border-t-2 border-dashed border-ink/20 pt-2 font-display text-2xl"><dt>الإجمالي المدفوع</dt><dd className="tabular-nums">{formatEgp(order.totalCents)}</dd></div>
              </dl>
            </div>
          </div>

          {/* Sidebar: payment + proof */}
          <aside className="flex min-w-0 flex-col gap-5">
            {order.status === "pending" ? (
              <>
                <div className="card flex flex-col gap-3 p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 font-display text-2xl"><Store className="size-5" /> تعليمات الدفع اليدوي</h2>
                  <p className="whitespace-pre-line text-sm font-semibold leading-7 text-ink-soft">{settings.paymentInstructions}</p>
                  <div className="rounded-2xl border-2 border-dashed border-ink/30 bg-paper p-3 text-xs font-bold leading-6 text-ink-soft">
                    بعد التحويل، ارفع صورة الإيصال. لا يُعتبر الإيصال تأكيداً لاستلام الأموال؛ التأكيد النهائي من المالك فقط.
                  </div>
                </div>
                <ProofUploader orderId={order.id} currentUrl={order.paymentProofUrl} note={order.paymentProofNote} />
              </>
            ) : (
              <div className="card flex flex-col gap-3 p-5 sm:p-6">
                <h2 className="font-display text-2xl">حالة الدفع</h2>
                <Pill tone={orderStatusTone(order.status)} className="w-fit !text-sm">{ORDER_STATUS_LABEL[order.status] ?? order.status}</Pill>
                {order.paymentProofUrl ? (
                  <a href={order.paymentProofUrl} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-2xl border-2 border-ink">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={order.paymentProofUrl} alt="إيصال الدفع" className="max-h-72 w-full object-cover" />
                  </a>
                ) : null}
                {order.paymentReviewedAt ? <p className="text-xs font-bold text-muted">روجع في {formatDateTime(order.paymentReviewedAt)}</p> : null}
                {order.adminNote ? <p className="rounded-2xl bg-paper p-3 text-xs font-bold leading-6">ملاحظة الإدارة: {order.adminNote}</p> : null}
              </div>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}
