import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ExternalLink, FileDown, Gift, Receipt, Star } from "lucide-react";
import { db } from "@/db";
import { gifts, orderItems, orders, productReviews, products, stores } from "@/db/schema";
import { SiteHeader } from "@/components/site-header";
import { SubmitButton } from "@/components/market/client";
import { Flash, StatusChip } from "@/components/market/ui";
import { cancelOrderAction, customizeGiftAction, submitPaymentAction, submitReviewAction } from "@/app/market-actions";
import { getCurrentUser } from "@/lib/auth";
import { createDownloadTicket } from "@/lib/download-link";
import { formatDateAr, formatMoney, getMarketSettings, ORDER_STATUS_LABELS } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تفاصيل الطلب", robots: { index: false, follow: false } };

type Params = Promise<{ orderNumber: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

const STEPS = [
  { key: "pending", label: "إنشاء الطلب" },
  { key: "under_review", label: "مراجعة الدفع" },
  { key: "paid", label: "تأكيد الدفع" },
  { key: "completed", label: "تسليم الهدية" },
];

export default async function OrderPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { orderNumber } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/orders/${encodeURIComponent(orderNumber)}`);

  const [order] = await db.select().from(orders).where(and(eq(orders.orderNumber, orderNumber.slice(0, 40)), eq(orders.userId, user.id))).limit(1);
  if (!order) notFound();

  const items = await db
    .select({ item: orderItems, product: products, store: { name: stores.name, slug: stores.slug } })
    .from(orderItems)
    .leftJoin(products, eq(products.id, orderItems.productId))
    .leftJoin(stores, eq(stores.id, orderItems.storeId))
    .where(eq(orderItems.orderId, order.id));
  const giftIds = items.map((i) => i.item.giftId).filter((v): v is string => Boolean(v));
  const itemIds = items.map((i) => i.item.id);
  const [giftRows, reviewRows, settings] = await Promise.all([
    giftIds.length ? db.select({ id: gifts.id, token: gifts.token }).from(gifts).where(inArray(gifts.id, giftIds)) : Promise.resolve([]),
    itemIds.length ? db.select({ orderItemId: productReviews.orderItemId, rating: productReviews.rating }).from(productReviews).where(inArray(productReviews.orderItemId, itemIds)) : Promise.resolve([]),
    getMarketSettings(),
  ]);
  const giftToken = new Map(giftRows.map((g) => [g.id, g.token]));
  const reviewed = new Map(reviewRows.map((r) => [r.orderItemId, r.rating]));

  const status = ORDER_STATUS_LABELS[order.status] ?? { label: order.status, tone: "bg-white" };
  const isPaid = order.status === "paid" || order.status === "completed";
  const awaiting = order.status === "pending" || order.status === "under_review";
  const stepIndex = STEPS.findIndex((s) => s.key === order.status);

  return (
    <>
      <SiteHeader />
      <main className="page-enter mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
        <Flash ok={sp.ok} err={sp.err} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-bold text-ink-soft">طلب رقم</p>
            <h1 dir="ltr" className="text-start font-display text-[clamp(2rem,6vw,3.2rem)]">{order.orderNumber}</h1>
            <p className="text-sm font-bold text-muted">{formatDateAr(order.createdAt)}</p>
          </div>
          <StatusChip {...status} />
        </div>

        {stepIndex >= 0 ? (
          <ol className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.key} className={`rounded-2xl border-2 border-ink p-3 text-center text-sm font-bold ${i <= stepIndex ? "bg-lime shadow-hard-sm" : "bg-white text-muted"}`}>{i + 1}. {s.label}</li>
            ))}
          </ol>
        ) : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="min-w-0 space-y-4">
            {items.map(({ item, product, store }) => {
              const token = item.giftId ? giftToken.get(item.giftId) : undefined;
              const custom = item.customization as Record<string, string>;
              return (
                <article key={item.id} className="card bg-white p-5">
                  <div className="flex gap-4">
                    {product?.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.images[0]} alt="" className="size-20 shrink-0 rounded-2xl border-2 border-ink object-cover" />
                    ) : (
                      <span className="grid size-20 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-paper text-3xl">🎁</span>
                    )}
                    <div className="min-w-0">
                      <p className="font-display text-2xl leading-tight">{product ? <Link href={`/marketplace/${product.slug}`} className="hover:text-flame">{item.title}</Link> : item.title}</p>
                      {store ? <Link href={`/stores/${store.slug}`} className="text-sm font-bold text-ink-soft hover:underline">{store.name}</Link> : null}
                      <p className="mt-1 font-bold tabular-nums">{formatMoney(item.discountCents > 0 || item.paidCents > 0 ? item.paidCents : item.totalCents)}</p>
                    </div>
                  </div>

                  {isPaid && product ? (
                    <div className="mt-5 space-y-4 border-t-2 border-dashed border-ink pt-5">
                      {token ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-mint p-3 font-bold">
                          <Gift className="size-5" /> هديتك جاهزة:
                          <Link href={`/g/${token}`} target="_blank" className="btn btn-ink btn-sm"><ExternalLink className="size-4" /> افتح الهدية</Link>
                          <Link href="/dashboard/gifts" className="btn btn-white btn-sm">إدارة ومشاركة</Link>
                        </div>
                      ) : null}
                      <details open={!token} className="rounded-2xl border-2 border-ink bg-paper p-4">
                        <summary className="cursor-pointer font-display text-xl">{token ? "تعديل التخصيص" : "خصّص هديتك الآن ✨"}</summary>
                        <form action={customizeGiftAction} className="mt-4 grid gap-3">
                          <input type="hidden" name="orderNumber" value={order.orderNumber} />
                          <input type="hidden" name="orderItemId" value={item.id} />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div><label className="label">اسم المستلم</label><input name="recipientName" required minLength={2} maxLength={60} defaultValue={custom.recipientName ?? ""} className="field" /></div>
                            <div><label className="label">اسمك (المرسل)</label><input name="senderName" required minLength={2} maxLength={60} defaultValue={custom.senderName ?? user.name} className="field" /></div>
                          </div>
                          <div><label className="label">عنوان الهدية (اختياري)</label><input name="headline" maxLength={120} defaultValue={custom.headline ?? ""} className="field" placeholder="كل سنة وانتي فرحتي" /></div>
                          <div><label className="label">رسالتك</label><textarea name="message" required minLength={10} maxLength={600} rows={4} defaultValue={custom.message ?? ""} className="field" /></div>
                          <SubmitButton className="btn btn-flame">{token ? "حفظ التعديلات" : "إنشاء رابط الهدية"}</SubmitButton>
                        </form>
                      </details>
                      {product.downloadFileUrl ? (
                        <a href={`/api/download?order=${order.id}&t=${encodeURIComponent(createDownloadTicket(user.id, order.id))}`} target="_blank" rel="noreferrer" className="btn btn-lime btn-sm">
                          <FileDown className="size-4" /> تحميل الملف المدفوع (رابط قصير الأجل)
                        </a>
                      ) : null}
                      {product.designFiles.length ? (
                        <div>
                          <p className="label">ملفات التصميم</p>
                          <div className="flex flex-wrap gap-2">
                            {product.designFiles.map((f, i) => (
                              <a
                                key={`${f}-${i}`}
                                href={`/api/download?order=${order.id}&file=${i}&t=${encodeURIComponent(createDownloadTicket(user.id, order.id))}`}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-white btn-sm"
                              >
                                <FileDown className="size-4" /> ملف {i + 1}
                              </a>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {reviewed.has(item.id) ? (
                        <p className="flex items-center gap-2 font-bold text-ink-soft"><Star className="size-4 fill-flame" /> قيّمت هذا المنتج بـ {reviewed.get(item.id)} نجوم. شكراً!</p>
                      ) : (
                        <form action={submitReviewAction} className="grid gap-2 rounded-2xl border-2 border-ink bg-white p-4">
                          <input type="hidden" name="orderNumber" value={order.orderNumber} />
                          <input type="hidden" name="orderItemId" value={item.id} />
                          <p className="font-display text-xl">قيّم المنتج</p>
                          <div className="flex flex-wrap gap-2">
                            {[5, 4, 3, 2, 1].map((n) => (
                              <label key={n} className="chip cursor-pointer bg-paper has-[:checked]:bg-lime">
                                <input type="radio" name="rating" value={n} required className="sr-only" /> {"★".repeat(n)}
                              </label>
                            ))}
                          </div>
                          <textarea name="comment" rows={2} maxLength={1000} className="field" placeholder="رأيك يساعد غيرك" />
                          <SubmitButton className="btn btn-lime btn-sm">إرسال التقييم</SubmitButton>
                        </form>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </section>

          <aside className="min-w-0 space-y-4">
            <div className="card bg-white p-5">
              <p className="font-display text-2xl">ملخص الدفع</p>
              <dl className="mt-3 space-y-1 font-bold">
                <div className="flex justify-between"><dt>المجموع</dt><dd className="tabular-nums">{formatMoney(order.subtotalCents)}</dd></div>
                {order.discountCents ? <div className="flex justify-between text-flame"><dt>خصم {order.couponCode}</dt><dd className="tabular-nums">− {formatMoney(order.discountCents)}</dd></div> : null}
                <div className="flex justify-between border-t-2 border-ink pt-2 text-xl"><dt>الإجمالي</dt><dd className="tabular-nums">{formatMoney(order.totalCents)}</dd></div>
              </dl>
              {order.adminNote ? <p className="mt-3 rounded-xl bg-paper p-3 text-sm font-bold">ملاحظة الإدارة: {order.adminNote}</p> : null}
            </div>

            {awaiting ? (
              <div className="card bg-peach p-5">
                <p className="flex items-center gap-2 font-display text-2xl"><Receipt className="size-6" /> إتمام الدفع</p>
                <p className="mt-2 whitespace-pre-line text-sm font-bold leading-7">{settings.paymentInstructions}</p>
                {order.status === "under_review" ? (
                  <p className="mt-3 rounded-xl border-2 border-ink bg-white p-3 text-sm font-bold">
                    استلمنا بيانات الدفع ({order.paymentProvider} · {order.paymentReference}). رفع الإيصال لا يعني تأكيد الطلب — سيتم التأكيد بعد تحقق الإدارة من وصول المبلغ.
                  </p>
                ) : null}
                <form action={submitPaymentAction} className="mt-4 grid gap-3">
                  <input type="hidden" name="orderNumber" value={order.orderNumber} />
                  <select name="method" required defaultValue={order.paymentProvider === "manual" ? "" : order.paymentProvider} className="field">
                    <option value="" disabled>وسيلة الدفع</option>
                    <option value="instapay">InstaPay</option>
                    <option value="vodafone_cash">فودافون كاش</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                  </select>
                  <input name="reference" required minLength={4} maxLength={120} defaultValue={order.paymentReference} className="field" placeholder="رقم العملية / المرجع" dir="ltr" />
                  <label className="label">صورة الإيصال (اختياري)</label>
                  <input type="file" name="receipt" accept="image/*" className="field" />
                  <SubmitButton className="btn btn-ink">{order.status === "under_review" ? "تحديث بيانات الدفع" : "إرسال بيانات الدفع"}</SubmitButton>
                </form>
                {order.status === "pending" ? (
                  <form action={cancelOrderAction} className="mt-3">
                    <input type="hidden" name="orderNumber" value={order.orderNumber} />
                    <SubmitButton className="btn btn-white btn-sm w-full" confirm="إلغاء الطلب؟">إلغاء الطلب</SubmitButton>
                  </form>
                ) : null}
              </div>
            ) : null}
            <Link href="/dashboard/purchases" className="btn btn-white w-full">كل مشترياتي</Link>
          </aside>
        </div>
      </main>
    </>
  );
}
