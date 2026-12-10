"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgePercent, CheckCircle2, Loader2, Lock, PartyPopper, ShieldCheck, UploadCloud } from "lucide-react";
import { createOrderAction, createReviewAction, previewCouponAction, submitProofAction } from "@/app/marketplace/actions";
import { ImageUploader, StarsInput } from "@/components/marketplace/controls-common";
import { formatEgp } from "@/lib/marketplace/format";

export type PurchaseProduct = {
  id: string;
  slug: string;
  title: string;
  priceCents: number;
  discountPriceCents: number;
  saleEndsAt: string | null;
  customizableDesigns: Array<{ id: string; name: string; url: string }>;
  hasPreviewTemplate: boolean;
  authed: boolean;
  defaultName?: string;
};

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [target]);
  return useMemo(() => {
    if (!target) return null;
    const diff = Math.max(0, new Date(target).getTime() - now);
    const days = Math.floor(diff / 86_400_000);
    const hours = Math.floor((diff % 86_400_000) / 3_600_000);
    const minutes = Math.floor((diff % 3_600_000) / 60_000);
    const seconds = Math.floor((diff % 60_000) / 1000);
    return { expired: diff <= 0, label: `${days} يوم ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` };
  }, [target, now]);
}

export function PurchasePanel({ product }: { product: PurchaseProduct }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [couponPending, startCoupon] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [couponMessage, setCouponMessage] = useState<{ ok: boolean; text: string; discount?: number } | null>(null);

  const activeSale =
    product.discountPriceCents > 0 &&
    product.discountPriceCents < product.priceCents &&
    (!product.saleEndsAt || new Date(product.saleEndsAt).getTime() > Date.now());
  const unit = activeSale ? product.discountPriceCents : product.priceCents;
  const countdown = useCountdown(activeSale ? product.saleEndsAt : null);

  const [form, setForm] = useState({
    buyerName: product.defaultName ?? "",
    buyerPhone: "",
    recipientName: "",
    senderName: product.defaultName ?? "",
    message: "",
    buyerNote: "",
    couponCode: "",
  });
  const [designId, setDesignId] = useState(product.customizableDesigns[0]?.id ?? "");
  const discount = couponMessage?.ok && couponMessage.discount ? couponMessage.discount : 0;
  const total = Math.max(0, unit - discount);

  function set(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function applyCoupon() {
    if (!form.couponCode.trim()) return;
    setCouponMessage(null);
    startCoupon(async () => {
      const result = await previewCouponAction(form.couponCode, product.id);
      if (result.ok) setCouponMessage({ ok: true, text: `تم تفعيل الكوبون ${result.code} — خصم ${formatEgp(result.discountCents)}`, discount: result.discountCents });
      else setCouponMessage({ ok: false, text: result.error });
    });
  }

  function submit() {
    setError(null);
    if (!product.authed) {
      router.push(`/login?next=/marketplace/product/${product.slug}`);
      return;
    }
    startTransition(async () => {
      const result = await createOrderAction({
        productId: product.id,
        buyerName: form.buyerName,
        buyerPhone: form.buyerPhone,
        couponCode: couponMessage?.ok ? form.couponCode : "",
        customization: {
          recipientName: form.recipientName || form.buyerName,
          senderName: form.senderName,
          message: form.message,
          buyerNote: form.buyerNote,
        },
        designSelection: { designId, designName: product.customizableDesigns.find((d) => d.id === designId)?.name ?? "" },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/account/orders/${result.orderId}?created=1`);
    });
  }

  return (
    <div className="card flex flex-col gap-5 p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-ink-soft">السعر</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <span className="font-display text-5xl leading-none tabular-nums">{formatEgp(unit)}</span>
            {activeSale ? <span className="text-lg font-bold text-muted line-through tabular-nums">{formatEgp(product.priceCents)}</span> : null}
          </div>
        </div>
        {activeSale && countdown && !countdown.expired ? (
          <span className="chip bg-flame font-display text-base tabular-nums">ينتهي العرض خلال {countdown.label}</span>
        ) : null}
      </div>

      {product.customizableDesigns.length > 0 ? (
        <div>
          <p className="label">اختر التصميم / القالب القابل للتخصيص</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {product.customizableDesigns.map((design) => (
              <button
                key={design.id}
                type="button"
                onClick={() => setDesignId(design.id)}
                className={`overflow-hidden rounded-2xl border-2 text-start transition ${designId === design.id ? "border-ink shadow-hard-sm ring-4 ring-lime" : "border-ink/20 hover:border-ink"}`}
              >
                {design.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={design.url} alt={design.name} className="aspect-video w-full object-cover" />
                ) : (
                  <span className="grid aspect-video place-items-center bg-paper text-3xl">🎨</span>
                )}
                <span className="block truncate bg-white px-2 py-1.5 text-xs font-bold">{design.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="buyerName">اسم المشتري *</label>
          <input id="buyerName" className="field" value={form.buyerName} onChange={(e) => set("buyerName", e.target.value)} placeholder="الاسم بالكامل" />
        </div>
        <div>
          <label className="label" htmlFor="buyerPhone">رقم الهاتف / واتساب *</label>
          <input id="buyerPhone" className="field" dir="ltr" inputMode="tel" value={form.buyerPhone} onChange={(e) => set("buyerPhone", e.target.value)} placeholder="01xxxxxxxxx" />
        </div>
        <div>
          <label className="label" htmlFor="recipientName">اسم المُهدى إليه</label>
          <input id="recipientName" className="field" value={form.recipientName} onChange={(e) => set("recipientName", e.target.value)} placeholder="مثلاً: أحمد" />
        </div>
        <div>
          <label className="label" htmlFor="senderName">اسم المُرسِل</label>
          <input id="senderName" className="field" value={form.senderName} onChange={(e) => set("senderName", e.target.value)} placeholder="من أنت؟" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="message">رسالة الهدية / تفاصيل التخصيص</label>
          <textarea id="message" className="field min-h-24" value={form.message} onChange={(e) => set("message", e.target.value)} placeholder="اكتب الكلام اللي تحب يظهر في الهدية، أو أي تفاصيل تخص التصميم..." />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="couponCode">كوبون الخصم</label>
        <div className="flex gap-2">
          <input
            id="couponCode"
            className="field uppercase"
            dir="ltr"
            value={form.couponCode}
            onChange={(e) => { set("couponCode", e.target.value.toUpperCase()); setCouponMessage(null); }}
            placeholder="FARHA15"
          />
          <button type="button" onClick={applyCoupon} disabled={couponPending || !form.couponCode.trim()} className="btn btn-white shrink-0">
            {couponPending ? <Loader2 className="size-4 animate-spin" /> : <BadgePercent className="size-4" />}
            تطبيق
          </button>
        </div>
        {couponMessage ? (
          <p className={`mt-2 flex items-center gap-1.5 text-sm font-bold ${couponMessage.ok ? "text-ink" : "text-flame"}`}>
            {couponMessage.ok ? <CheckCircle2 className="size-4" /> : null} {couponMessage.text}
          </p>
        ) : null}
      </div>

      <div className="rounded-2xl border-2 border-dashed border-ink/30 bg-paper p-4">
        <div className="flex items-center justify-between text-sm font-bold text-ink-soft">
          <span>سعر المنتج</span><span className="tabular-nums">{formatEgp(unit)}</span>
        </div>
        {discount > 0 ? (
          <div className="mt-1.5 flex items-center justify-between text-sm font-bold text-green-700">
            <span>خصم الكوبون</span><span className="tabular-nums">- {formatEgp(discount)}</span>
          </div>
        ) : null}
        <div className="mt-2 flex items-center justify-between border-t-2 border-dashed border-ink/20 pt-2.5 font-display text-3xl">
          <span>الإجمالي النهائي</span><span className="tabular-nums">{formatEgp(total)}</span>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl border-2 border-ink bg-peach px-4 py-3 text-sm font-bold">{error}</p>
      ) : null}

      <button type="button" onClick={submit} disabled={pending} className="btn btn-flame btn-lg w-full">
        {pending ? <Loader2 className="size-5 animate-spin" /> : <PartyPopper className="size-5" />}
        {product.authed ? "اشترِ الهدية وابدأ التخصيص" : "سجّل دخول واشترِ الهدية"}
      </button>

      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-bold text-ink-soft">
        <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-flame" /> دفع يدوي مراجَع من المالك</span>
        <span className="inline-flex items-center gap-1.5"><Lock className="size-4 text-flame" /> بياناتك محفوظة بسرية</span>
        {product.hasPreviewTemplate ? <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="size-4 text-flame" /> معاينة تفاعلية للهدية</span> : null}
      </div>
    </div>
  );
}

export function ProofUploader({ orderId, currentUrl = "", note = "" }: { orderId: string; currentUrl?: string; note?: string }) {
  const router = useRouter();
  const [url, setUrl] = useState(currentUrl);
  const [proofNote, setProofNote] = useState(note);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save() {
    if (!url) {
      setMessage({ ok: false, text: "ارفع صورة إيصال التحويل أولاً" });
      return;
    }
    setMessage(null);
    startTransition(async () => {
      const result = await submitProofAction(orderId, url, proofNote);
      if (result.ok) {
        setMessage({ ok: true, text: "تم إرسال الإيصال. سيؤكد المالك استلام المبلغ يدوياً." });
        router.refresh();
      } else setMessage({ ok: false, text: result.error });
    });
  }

  return (
    <div className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <span className="grid size-10 place-items-center rounded-2xl border-2 border-ink bg-lime shadow-hard-sm"><UploadCloud className="size-5" /></span>
        <div>
          <h3 className="font-display text-2xl leading-tight">رفع إيصال التحويل</h3>
          <p className="text-xs font-bold text-ink-soft">رفع الإيصال لا يعني تأكيد الدفع — التأكيد يتم يدوياً من المالك بعد مراجعة الحوالة.</p>
        </div>
      </div>
      <ImageUploader value={url} onChange={setUrl} kind="proof" label="ارفع صورة إيصال فودافون كاش / إنستاباي / البنك" />
      <textarea className="field min-h-20" placeholder="ملاحظة للمالك (اختياري): رقم العملية / اسم المحوِّل..." value={proofNote} onChange={(e) => setProofNote(e.target.value)} />
      {message ? <p className={`rounded-xl border-2 border-ink px-3 py-2 text-sm font-bold ${message.ok ? "bg-mint" : "bg-peach"}`}>{message.text}</p> : null}
      <button type="button" onClick={save} disabled={pending} className="btn btn-ink w-full">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
        {currentUrl ? "تحديث الإيصال" : "إرسال الإيصال للمراجعة"}
      </button>
    </div>
  );
}

export function ReviewForm({ orderItemId, productSlug }: { orderItemId: string; productSlug: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createReviewAction({ orderItemId, rating, title, comment });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(true);
      router.refresh();
    });
  }

  if (done) {
    return (
      <div className="card flex items-center gap-3 !rounded-2xl bg-mint p-5">
        <CheckCircle2 className="size-7 shrink-0" />
        <p className="font-bold">شكراً لتقييمك! تم نشر مراجعتك على صفحة المنتج.</p>
      </div>
    );
  }

  return (
    <div className="card flex flex-col gap-4 !rounded-2xl p-5">
      <h4 className="font-display text-2xl">قيّم تجربتك مع المنتج</h4>
      <StarsInput value={rating} onChange={setRating} />
      <input className="field" placeholder="عنوان مختصر (اختياري)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <textarea className="field min-h-24" placeholder="اكتب رأيك في جودة الهدية والتعامل..." value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1200} />
      {error ? <p className="rounded-xl border-2 border-ink bg-peach px-3 py-2 text-sm font-bold">{error}</p> : null}
      <div>
        <button type="button" onClick={submit} disabled={pending} className="btn btn-flame">
          {pending ? <Loader2 className="size-4 animate-spin" /> : null} نشر التقييم
        </button>
        <Link href={`/marketplace/product/${productSlug}`} className="btn btn-white ms-2">صفحة المنتج</Link>
      </div>
    </div>
  );
}
