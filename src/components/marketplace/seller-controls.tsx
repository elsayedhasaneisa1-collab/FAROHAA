"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import {
  BadgeCheck,
  Banknote,
  CheckCircle2,
  Loader2,
  PackageCheck,
  PauseCircle,
  PlayCircle,
  Reply,
  Save,
  Send,
  Store as StoreIcon,
  Wallet,
} from "lucide-react";
import {
  applySellerAction,
  deleteProductAction,
  deliverItemAction,
  replyReviewAction,
  requestWithdrawalAction,
  saveProductAction,
  saveSellerCouponAction,
  setProductActiveAction,
  toggleSellerCouponAction,
  deleteSellerCouponAction,
  updateStoreAction,
  type SellerActionResult,
} from "@/app/seller/actions";
import { DeleteIconButton, ImageUploader, MultiImageUploader } from "@/components/marketplace/controls-common";
import { FieldError } from "@/components/marketplace/ui";
import { formatEgp } from "@/lib/marketplace/format";

function toLocalInput(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function FormStatus({ state }: { state: SellerActionResult | null }) {
  if (!state) return null;
  if (!state.ok) return <FieldError message={state.error} />;
  return (
    <p className="flex items-center gap-2 rounded-xl border-2 border-ink bg-mint px-3 py-2 text-sm font-bold">
      <CheckCircle2 className="size-4" /> تم الحفظ بنجاح
    </p>
  );
}

// ---------------------------------------------------------------------------
// 1. Seller application
// ---------------------------------------------------------------------------

export function ApplySellerForm({ categories }: { categories: Array<{ id: string; nameAr: string; icon: string }> }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(applySellerAction, null);
  const [logoUrl, setLogoUrl] = useState("");

  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={formAction} className="card flex flex-col gap-4 p-6 sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="storeName">اسم المتجر *</label>
          <input id="storeName" name="storeName" className="field" minLength={3} maxLength={80} required placeholder="مثلاً: متجر فرحة للهدايا الرقمية" />
        </div>
        <div>
          <label className="label" htmlFor="phone">رقم التواصل / واتساب *</label>
          <input id="phone" name="phone" className="field" dir="ltr" inputMode="tel" required placeholder="01xxxxxxxxx" />
        </div>
        <div>
          <label className="label" htmlFor="categoryId">تصنيف المتجر</label>
          <select id="categoryId" name="categoryId" className="field" defaultValue="">
            <option value="">بدون تصنيف محدد</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.nameAr}</option>
            ))}
          </select>
        </div>
        <div>
          <span className="label">شعار المتجر</span>
          <input type="hidden" name="logoUrl" value={logoUrl} />
          <ImageUploader value={logoUrl} onChange={setLogoUrl} kind="logo" label="ارفع شعار المتجر" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="description">وصف المتجر وما يقدمه</label>
        <textarea id="description" name="description" className="field min-h-28" maxLength={1200} placeholder="اكتب نبذة عن متجرك، نوع الهدايا/التصميمات التي تبيعها، ولماذا يثق بك العملاء..." />
      </div>

      <FormStatus state={state} />
      <button type="submit" disabled={pending} className="btn btn-flame btn-lg w-full sm:w-auto">
        {pending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
        إرسال طلب الانضمام للمراجعة
      </button>
      <p className="text-xs font-bold leading-6 text-muted">
        بعد المراجعة والموافقة من المالك سيتم تفعيل متجرك المستقل على الرابط <span dir="ltr" className="rounded bg-paper-2 px-1.5 py-0.5">/stores/اسم-متجرك</span> وستتمكن من إضافة المنتجات ومتابعة الأرباح.
      </p>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 2. Product create / edit form
// ---------------------------------------------------------------------------

export type ProductInitial = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  features: string[];
  categoryId: string | null;
  priceCents: number;
  discountPriceCents: number;
  saleEndsAt: string | null;
  images: string[];
  previewVideoUrl: string;
  previewTemplateId: string | null;
  customizableDesigns: Array<{ id: string; name: string; url: string }>;
  status: string;
  rejectionReason: string;
};

export function ProductForm({
  categories,
  templates,
  initial,
}: {
  categories: Array<{ id: string; nameAr: string; icon: string }>;
  templates: Array<{ id: string; name: string; emoji: string }>;
  initial?: ProductInitial;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveProductAction, null);
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [designs, setDesigns] = useState<string[]>(initial?.customizableDesigns.map((d) => d.url) ?? []);

  useEffect(() => {
    if (state?.ok) router.push("/seller/products");
  }, [state, router]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {initial?.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <input type="hidden" name="designs" value={JSON.stringify(designs)} />

      {initial?.status === "rejected" && initial.rejectionReason ? (
        <div className="rounded-2xl border-2 border-ink bg-peach p-4 text-sm font-bold">
          سبب الرفض: {initial.rejectionReason} — عدّل المنتج ثم أرسله للمراجعة مرة أخرى.
        </div>
      ) : null}

      <section className="card flex flex-col gap-4 p-5 sm:p-7">
        <h2 className="font-display text-3xl">المعلومات الأساسية</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">اسم الهدية / المنتج *</label>
            <input id="title" name="title" className="field" required minLength={3} maxLength={120} defaultValue={initial?.title ?? ""} placeholder="مثلاً: هدية عيد ميلاد تفاعلية بالصور" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="subtitle">جملة تسويقية مختصرة</label>
            <input id="subtitle" name="subtitle" className="field" maxLength={180} defaultValue={initial?.subtitle ?? ""} placeholder="مثلاً: افتح الهدية وشوف المفاجأة مع كونفيتي ورسالة بصوتك" />
          </div>
          <div>
            <label className="label" htmlFor="categoryId">المناسبة / التصنيف</label>
            <select id="categoryId" name="categoryId" className="field" defaultValue={initial?.categoryId ?? ""}>
              <option value="">بدون تصنيف</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.nameAr}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="previewTemplateId">قالب المعاينة التفاعلية (اختياري)</label>
            <select id="previewTemplateId" name="previewTemplateId" className="field" defaultValue={initial?.previewTemplateId ?? ""}>
              <option value="">بدون قالب — معاينة بالصور/الفيديو</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description">وصف المنتج وتفاصيله</label>
            <textarea id="description" name="description" className="field min-h-32" maxLength={6000} defaultValue={initial?.description ?? ""} placeholder="اشرح محتوى الهدية، طريقة التخصيص، صيغة الملفات المستلمة، ومدة التسليم..." />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="features">المميزات (ميزة في كل سطر)</label>
            <textarea id="features" name="features" className="field min-h-28" defaultValue={initial?.features.join("\n") ?? ""} placeholder={"تصميم تفاعلي يفتح بالحركة\nرسالة مخصصة باسم المستلم\nملف PDF عالي الجودة جاهز للطباعة"} />
          </div>
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5 sm:p-7">
        <h2 className="font-display text-3xl">الصور والفيديو والتصميمات</h2>
        <div>
          <span className="label">صور المنتج (أول صورة هي الغلاف)</span>
          <MultiImageUploader values={images} onChange={setImages} kind="product" />
        </div>
        <div>
          <label className="label" htmlFor="previewVideoUrl">رابط فيديو معاينة (يوتيوب / رابط مباشر)</label>
          <input id="previewVideoUrl" name="previewVideoUrl" className="field" dir="ltr" defaultValue={initial?.previewVideoUrl ?? ""} placeholder="https://..." />
        </div>
        <div>
          <span className="label">تصميمات / قوالب قابلة للتخصيص (صور)</span>
          <MultiImageUploader values={designs} onChange={setDesigns} kind="product" max={10} />
          <p className="mt-1.5 text-xs font-bold text-muted">تظهر للعميل كخيارات تصميم يختار منها أثناء الشراء، وتُحفظ ضمن طلبه.</p>
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5 sm:p-7">
        <h2 className="font-display text-3xl">السعر والعرض</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="priceEgp">سعر الهدية (ج.م) *</label>
            <input id="priceEgp" name="priceEgp" type="number" min="1" step="0.5" required className="field" defaultValue={initial ? (initial.priceCents / 100).toString() : ""} placeholder="200" />
          </div>
          <div>
            <label className="label" htmlFor="discountEgp">سعر التخفيض (ج.م)</label>
            <input id="discountEgp" name="discountEgp" type="number" min="0" step="0.5" className="field" defaultValue={initial?.discountPriceCents ? (initial.discountPriceCents / 100).toString() : ""} placeholder="170" />
          </div>
          <div>
            <label className="label" htmlFor="saleEndsAt">مدة العرض — ينتهي في</label>
            <input id="saleEndsAt" name="saleEndsAt" type="datetime-local" className="field" defaultValue={toLocalInput(initial?.saleEndsAt)} />
          </div>
        </div>
      </section>

      <FormStatus state={state} />

      <div className="flex flex-wrap gap-3">
        {initial?.status === "approved" ? (
          <button type="submit" name="intent" value="save" disabled={pending} className="btn btn-ink btn-lg">
            {pending ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />} حفظ التعديلات
          </button>
        ) : (
          <button type="submit" name="intent" value="submit" disabled={pending} className="btn btn-flame btn-lg">
            {pending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />} إرسال للمراجعة والنشر
          </button>
        )}
        <button type="submit" name="intent" value="draft" disabled={pending} className="btn btn-white btn-lg">
          <Save className="size-5" /> حفظ كمسودة
        </button>
        <Link href="/seller/products" className="btn btn-white btn-lg">رجوع للقائمة</Link>
      </div>
      <p className="text-xs font-bold text-muted">المنتجات الجديدة أو المعدّلة تُنشر بعد موافقة الإدارة، ويمكنك إيقافها أو حذفها في أي وقت من قائمة المنتجات.</p>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 3. Store profile
// ---------------------------------------------------------------------------

export function StoreForm({
  store,
  seller,
}: {
  store: { name: string; tagline: string; description: string; logoUrl: string; coverUrl: string; slug: string };
  seller: { phone: string; payoutMethod: string; payoutDetails: string; payoutAccountName: string };
}) {
  const [state, formAction, pending] = useActionState(updateStoreAction, null);
  const [logoUrl, setLogoUrl] = useState(store.logoUrl);
  const [coverUrl, setCoverUrl] = useState(store.coverUrl);

  return (
    <form action={formAction} className="card flex flex-col gap-4 p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-lilac shadow-hard-sm"><StoreIcon className="size-6" /></span>
        <div>
          <h2 className="font-display text-3xl">بيانات المتجر</h2>
          <Link href={`/stores/${store.slug}`} className="text-xs font-bold text-flame hover:underline" dir="ltr">/stores/{store.slug} ↗</Link>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="s-name">اسم المتجر *</label>
          <input id="s-name" name="name" className="field" required maxLength={80} defaultValue={store.name} />
        </div>
        <div>
          <label className="label" htmlFor="tagline">الشعار المختصر</label>
          <input id="tagline" name="tagline" className="field" maxLength={160} defaultValue={store.tagline} placeholder="هدايا رقمية بتفرّح من القلب" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="s-desc">وصف المتجر</label>
          <textarea id="s-desc" name="description" className="field min-h-24" maxLength={2000} defaultValue={store.description} />
        </div>
        <div>
          <span className="label">الشعار</span>
          <input type="hidden" name="logoUrl" value={logoUrl} />
          <ImageUploader value={logoUrl} onChange={setLogoUrl} kind="logo" label="رفع شعار" />
        </div>
        <div>
          <span className="label">صورة الغلاف</span>
          <input type="hidden" name="coverUrl" value={coverUrl} />
          <ImageUploader value={coverUrl} onChange={setCoverUrl} kind="product" label="رفع غلاف عريض" />
        </div>
        <div>
          <label className="label" htmlFor="phone">رقم التواصل</label>
          <input id="phone" name="phone" className="field" dir="ltr" defaultValue={seller.phone} />
        </div>
        <div>
          <label className="label" htmlFor="payoutMethod">طريقة استلام الأرباح</label>
          <select id="payoutMethod" name="payoutMethod" className="field" defaultValue={seller.payoutMethod || "instapay"}>
            <option value="instapay">إنستاباي (InstaPay)</option>
            <option value="vodafone_cash">فودافون كاش</option>
            <option value="bank_transfer">تحويل بنكي</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="accountName">اسم صاحب الحساب</label>
          <input id="accountName" name="accountName" className="field" defaultValue={seller.payoutAccountName} />
        </div>
        <div>
          <label className="label" htmlFor="payoutDetails">رقم المحفظة / الحساب / الآيبان</label>
          <input id="payoutDetails" name="payoutDetails" className="field" dir="ltr" defaultValue={seller.payoutDetails} />
        </div>
      </div>
      <FormStatus state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-ink btn-lg">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />} حفظ بيانات المتجر
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 4. Withdrawal form
// ---------------------------------------------------------------------------

export function WithdrawalForm({ availableCents, minEgp }: { availableCents: number; minEgp: number }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(requestWithdrawalAction, null);

  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={formAction} className="card flex flex-col gap-4 p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-mint shadow-hard-sm"><Wallet className="size-6" /></span>
        <div>
          <h3 className="font-display text-2xl">طلب سحب أرباح</h3>
          <p className="text-xs font-bold text-ink-soft">المتاح للسحب: <span className="text-ink">{formatEgp(availableCents)}</span> — الحد الأدنى {minEgp} ج.م</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="amountEgp">المبلغ (ج.م) *</label>
          <input id="amountEgp" name="amountEgp" type="number" min={minEgp} step="1" required className="field" placeholder={String(minEgp)} />
        </div>
        <div>
          <label className="label" htmlFor="w-method">طريقة التحويل</label>
          <select id="w-method" name="method" className="field" defaultValue="instapay">
            <option value="instapay">إنستاباي</option>
            <option value="vodafone_cash">فودافون كاش</option>
            <option value="bank_transfer">تحويل بنكي</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="accountName">اسم صاحب الحساب</label>
          <input id="accountName" name="accountName" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="accountDetails">رقم الحساب / المحفظة / الآيبان *</label>
          <input id="accountDetails" name="accountDetails" className="field" dir="ltr" required minLength={3} />
        </div>
      </div>
      <FormStatus state={state} />
      <button type="submit" disabled={pending || availableCents <= 0} className="btn btn-lime btn-lg">
        {pending ? <Loader2 className="size-5 animate-spin" /> : <Banknote className="size-5" />} إرسال طلب السحب للمراجعة
      </button>
      <p className="text-xs font-bold text-muted">يتم حجز المبلغ من رصيدك المتاح فور إرسال الطلب، ثم يراجعه المالك ويحوّله يدوياً ويسجّل رقم العملية. في حالة الرفض يُعاد المبلغ لرصيدك.</p>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 5. Seller coupon form + row actions
// ---------------------------------------------------------------------------

export function SellerCouponForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveSellerCouponAction, null);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={formAction} className="card flex flex-col gap-4 p-6">
      <h3 className="font-display text-2xl">إنشاء كوبون لمتجرك</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="c-code">الكود *</label>
          <input id="c-code" name="code" className="field uppercase" dir="ltr" required minLength={3} maxLength={24} placeholder="EID2026" />
        </div>
        <div>
          <label className="label" htmlFor="c-type">نوع الخصم</label>
          <select id="c-type" name="discountType" className="field" defaultValue="percent">
            <option value="percent">نسبة مئوية %</option>
            <option value="fixed">مبلغ ثابت (ج.م)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="c-value">القيمة *</label>
          <input id="c-value" name="value" type="number" min="1" step="0.5" required className="field" placeholder="15" />
        </div>
        <div>
          <label className="label" htmlFor="c-min">الحد الأدنى للشراء (ج.م)</label>
          <input id="c-min" name="minPurchaseEgp" type="number" min="0" className="field" placeholder="0" />
        </div>
        <div>
          <label className="label" htmlFor="c-cap">حد أقصى للخصم (للنسبة)</label>
          <input id="c-cap" name="maxDiscountEgp" type="number" min="0" className="field" placeholder="بدون حد" />
        </div>
        <div>
          <label className="label" htmlFor="c-limit">عدد الاستخدامات</label>
          <input id="c-limit" name="usageLimit" type="number" min="1" className="field" placeholder="غير محدود" />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="label" htmlFor="c-exp">تاريخ انتهاء الصلاحية</label>
          <input id="c-exp" name="expiresAt" type="date" className="field" />
        </div>
      </div>
      <FormStatus state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-flame">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />} إنشاء الكوبون
        </button>
      </div>
    </form>
  );
}

export function SellerCouponRowActions({ couponId, active }: { couponId: string; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => {
          await toggleSellerCouponAction(couponId, !active);
          router.refresh();
        })}
        className="grid size-9 place-items-center rounded-full border-2 border-ink bg-white shadow-hard-sm transition hover:-translate-y-0.5"
        title={active ? "إيقاف" : "تفعيل"}
      >
        {active ? <PauseCircle className="size-4" /> : <PlayCircle className="size-4" />}
      </button>
      <DeleteIconButton onDelete={() => deleteSellerCouponAction(couponId)} label="حذف الكوبون" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Review reply
// ---------------------------------------------------------------------------

export function ReviewReplyForm({ reviewId, existing = "" }: { reviewId: string; existing?: string }) {
  const router = useRouter();
  const [reply, setReply] = useState(existing);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await replyReviewAction(reviewId, reply);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <textarea className="field min-h-16 !rounded-2xl text-sm" placeholder="اكتب ردك على التقييم..." value={reply} onChange={(e) => setReply(e.target.value)} maxLength={800} />
      {error ? <p className="text-xs font-bold text-flame">{error}</p> : null}
      <div>
        <button type="button" onClick={submit} disabled={pending || reply.trim().length < 2} className="btn btn-white btn-sm">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Reply className="size-4" />}
          {existing ? "تحديث الرد" : "رد على التقييم"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Order item delivery control
// ---------------------------------------------------------------------------

export function DeliverControl({ itemId, delivered }: { itemId: string; delivered: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [giftToken, setGiftToken] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (delivered) {
    return <span className="chip bg-mint"><PackageCheck className="size-4" /> تم التسليم — الأرباح متاحة</span>;
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await deliverItemAction(itemId, note, giftToken);
      if (!result.ok) setError(result.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-lime btn-sm">
        <PackageCheck className="size-4" /> تسليم المنتج وتحرير الأرباح
      </button>
    );
  }

  return (
    <div className="mt-2 flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
      <input className="field !rounded-xl text-sm" placeholder="رابط الهدية / التوكن (من منشئ هدايا فرحة)" dir="ltr" value={giftToken} onChange={(e) => setGiftToken(e.target.value)} />
      <textarea className="field min-h-16 !rounded-xl text-sm" placeholder="رسالة التسليم للعميل: رابط التحميل/المعاينة أو أي تعليمات..." value={note} onChange={(e) => setNote(e.target.value)} />
      {error ? <p className="text-xs font-bold text-flame">{error}</p> : null}
      <div className="flex gap-2">
        <button type="button" onClick={submit} disabled={pending} className="btn btn-ink btn-sm">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} تأكيد التسليم
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-white btn-sm">إلغاء</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. Product row actions (activate / pause / delete)
// ---------------------------------------------------------------------------

export function ProductRowActions({ productId, active, approved }: { productId: string; active: boolean; approved: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center justify-end gap-1.5">
      {approved ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => {
            await setProductActiveAction(productId, !active);
            router.refresh();
          })}
          className={`grid size-9 place-items-center rounded-full border-2 border-ink shadow-hard-sm transition hover:-translate-y-0.5 ${active ? "bg-peach" : "bg-mint"}`}
          title={active ? "إيقاف البيع" : "تفعيل البيع"}
        >
          {active ? <PauseCircle className="size-4" /> : <PlayCircle className="size-4" />}
        </button>
      ) : null}
      <DeleteIconButton onDelete={() => deleteProductAction(productId)} label="حذف المنتج" />
    </div>
  );
}
