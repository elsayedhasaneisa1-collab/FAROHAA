"use client";

import { useEffect, useState, useTransition, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Loader2,
  Percent,
  Scale,
  Store,
  ThumbsDown,
  ThumbsUp,
  WalletCards,
} from "lucide-react";
import {
  adjustWalletAction,
  confirmPaymentAction,
  deleteOwnerCouponAction,
  rejectPaymentAction,
  reviewProductAction,
  reviewSellerApplicationAction,
  reviewWithdrawalAction,
  saveMarketplaceSettingsAction,
  saveOwnerCouponAction,
  setOwnerCouponStatusAction,
  setSellerCommissionAction,
  setSellerStatusAction,
  type OwnerMarketActionResult,
} from "@/app/owner/marketplace/actions";
import { DeleteIconButton } from "@/components/marketplace/controls-common";
import { FieldError } from "@/components/marketplace/ui";
import type { MarketplaceSettings } from "@/lib/marketplace/access";

function useRefreshAfterOk(result: OwnerMarketActionResult | null) {
  const router = useRouter();
  useEffect(() => {
    if (result?.ok) router.refresh();
  }, [result, router]);
}

function InlineError({ error }: { error: string | null }) {
  if (!error) return null;
  return <p className="mt-1 text-xs font-bold text-flame">{error}</p>;
}

// ---------------------------------------------------------------------------
// Seller applications
// ---------------------------------------------------------------------------

export function ApplicationActions({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(decision: "approved" | "rejected") {
    const note = decision === "rejected" ? window.prompt("سبب رفض الطلب (سيظهر للمستخدم):", "بيانات غير مكتملة") ?? "" : "";
    if (decision === "rejected" && !note.trim()) return;
    if (decision === "approved" && !window.confirm("اعتماد البائع؟ سيتم إنشاء متجر مستقل له وترقية حسابه.")) return;
    setError(null);
    startTransition(async () => {
      const result = await reviewSellerApplicationAction(applicationId, decision, note);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        <button type="button" onClick={() => run("approved")} disabled={pending} className="btn btn-lime btn-sm">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <ThumbsUp className="size-4" />} موافقة وإنشاء المتجر
        </button>
        <button type="button" onClick={() => run("rejected")} disabled={pending} className="btn btn-white btn-sm !text-flame">
          <ThumbsDown className="size-4" /> رفض
        </button>
      </div>
      <InlineError error={error} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Existing sellers: suspend/resume + per-seller commission + manual adjustment
// ---------------------------------------------------------------------------

export function SellerStatusControls({ sellerId, status }: { sellerId: string; status: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const suspended = status === "suspended";

  function toggle() {
    const reason = suspended ? "" : window.prompt("سبب إيقاف المتجر (مخالفة):", "مخالفة لسياسات المنصة") ?? "";
    if (!suspended && !reason.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await setSellerStatusAction(sellerId, suspended ? "approved" : "suspended", reason);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={toggle} disabled={pending} className={`btn btn-sm ${suspended ? "btn-lime" : "btn-white !text-flame"}`}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : suspended ? <BadgeCheck className="size-4" /> : <Ban className="size-4" />}
        {suspended ? "إعادة تفعيل البائع والمتجر" : "إيقاف البائع والمتجر"}
      </button>
      <InlineError error={error} />
    </div>
  );
}

export function CommissionForm({ sellerId, currentBps }: { sellerId: string; currentBps: number | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(currentBps == null ? "" : (currentBps / 100).toString());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await setSellerCommissionAction(sellerId, value);
      if (result.ok) setMessage({ ok: true, text: "تم حفظ العمولة" });
      else setMessage({ ok: false, text: result.error });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className="grid size-9 place-items-center rounded-full border-2 border-ink bg-lilac" title="عمولة خاصة">
          <Percent className="size-4" />
        </span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          dir="ltr"
          className="field !w-24 !rounded-full !px-3 !py-1.5 text-center text-sm"
          placeholder="عامة"
          title="نسبة عمولة هذا البائع % — اتركها فارغة لاستخدام العمولة العامة"
        />
        <button type="button" onClick={save} disabled={pending} className="btn btn-ink btn-sm">
          {pending ? <Loader2 className="size-4 animate-spin" /> : "حفظ"}
        </button>
      </div>
      {message ? <span className={`text-[11px] font-bold ${message.ok ? "text-ink" : "text-flame"}`}>{message.text}</span> : <span className="text-[11px] font-bold text-muted">فارغ = العمولة العامة للمنصة</span>}
    </div>
  );
}

export function WalletAdjustForm({ sellerId }: { sellerId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(formData: FormData) {
    setError(null);
    formData.set("sellerId", sellerId);
    startTransition(async () => {
      const result = await adjustWalletAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-white btn-sm">
        <Scale className="size-4" /> تسوية يدوية
      </button>
    );
  }
  return (
    <form action={submit} className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
      <div className="flex gap-2">
        <select name="direction" className="field !rounded-xl !py-2 text-sm" defaultValue="credit">
          <option value="credit">إضافة (+)</option>
          <option value="debit">خصم (-)</option>
        </select>
        <input name="amountEgp" type="number" min="1" step="1" required className="field !rounded-xl !py-2 text-sm" placeholder="المبلغ ج.م" />
      </div>
      <input name="note" required minLength={3} className="field !rounded-xl !py-2 text-sm" placeholder="سبب التسوية / مرجعها" />
      {error ? <p className="text-xs font-bold text-flame">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn btn-ink btn-sm">{pending ? <Loader2 className="size-4 animate-spin" /> : <WalletCards className="size-4" />} تنفيذ التسوية</button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-white btn-sm">إلغاء</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Product moderation
// ---------------------------------------------------------------------------

export function ProductModerationActions({ productId, status }: { productId: string; status: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(decision: "approved" | "rejected" | "archived") {
    const reason = decision === "rejected" ? window.prompt("سبب رفض المنتج (سيظهر للبائع):", "المنتج لا يطابق سياسات المنصة") ?? "" : "";
    if (decision === "rejected" && !reason.trim()) return;
    if (decision === "approved" && !window.confirm("اعتماد المنتج ونشره في السوق؟")) return;
    setError(null);
    startTransition(async () => {
      const result = await reviewProductAction(productId, decision, reason);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1.5">
        {status !== "approved" ? (
          <button type="button" onClick={() => run("approved")} disabled={pending} className="btn btn-lime btn-sm">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />} اعتماد ونشر
          </button>
        ) : null}
        {status !== "rejected" ? (
          <button type="button" onClick={() => run("rejected")} disabled={pending} className="btn btn-white btn-sm !text-flame">
            <ThumbsDown className="size-4" /> رفض
          </button>
        ) : null}
        {status !== "archived" ? (
          <button type="button" onClick={() => run("archived")} disabled={pending} className="btn btn-white btn-sm">
            <Ban className="size-4" /> أرشفة
          </button>
        ) : null}
      </div>
      <InlineError error={error} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Payment review
// ---------------------------------------------------------------------------

export function PaymentReviewControls({ orderId, hasProof }: { orderId: string; hasProof: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function approve() {
    if (!window.confirm("تأكيد استلام حوالة هذا الطلب؟ سيتم تسجيل العمولة وأرباح البائع في السجل المالي.")) return;
    setError(null);
    startTransition(async () => {
      const result = await confirmPaymentAction(orderId);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }
  function reject() {
    const reason = window.prompt("سبب رفض الإيصال / إلغاء الطلب:", "لم يتم استلام المبلغ") ?? "";
    if (!reason.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await rejectPaymentAction(orderId, reason);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1.5">
        <button type="button" onClick={approve} disabled={pending} className="btn btn-lime btn-sm" title="تأكيد يدوي لاستلام المبلغ">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} تأكيد استلام الدفع
        </button>
        <button type="button" onClick={reject} disabled={pending} className="btn btn-white btn-sm !text-flame">
          <Ban className="size-4" /> رفض / إلغاء
        </button>
      </div>
      {!hasProof ? <span className="text-[11px] font-bold text-muted">لم يرفع العميل إيصالاً بعد</span> : null}
      <InlineError error={error} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Withdrawal review
// ---------------------------------------------------------------------------

export function WithdrawalReviewControls({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(formData: FormData) {
    formData.set("withdrawalId", requestId);
    setError(null);
    startTransition(async () => {
      const result = await reviewWithdrawalAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  if (!open) {
    return (
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setOpen(true)} className="btn btn-lime btn-sm"><ThumbsUp className="size-4" /> مراجعة وتحويل</button>
      </div>
    );
  }
  return (
    <form action={submit} className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-ink bg-paper p-3">
      <input name="transferReference" className="field !rounded-xl !py-2 text-sm" dir="ltr" placeholder="مرجع التحويل / رقم العملية (اختياري)" />
      <input name="adminNote" className="field !rounded-xl !py-2 text-sm" placeholder="ملاحظة للبائع (اختيارية)" />
      {error ? <p className="text-xs font-bold text-flame">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="decision" value="paid" disabled={pending} className="btn btn-lime btn-sm">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} تم التحويل — موافقة
        </button>
        <button type="submit" name="decision" value="rejected" disabled={pending} className="btn btn-white btn-sm !text-flame">
          <ThumbsDown className="size-4" /> رفض وإعادة الرصيد
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-white btn-sm">إغلاق</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Owner coupon form + row actions
// ---------------------------------------------------------------------------

export function OwnerCouponForm({ sellers }: { sellers: Array<{ id: string; displayName: string }> }) {
  const [state, formAction, pending] = useActionState(saveOwnerCouponAction, null);
  const [scope, setScope] = useState("platform");
  useRefreshAfterOk(state);

  return (
    <form action={formAction} className="card flex flex-col gap-4 p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-flame shadow-hard-sm"><BadgeCheck className="size-6" /></span>
        <h3 className="font-display text-3xl">إنشاء كوبون (منصة أو بائع)</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="o-code">الكود *</label>
          <input id="o-code" name="code" className="field uppercase" dir="ltr" required minLength={3} maxLength={24} placeholder="WELCOME15" />
        </div>
        <div>
          <label className="label" htmlFor="o-scope">النطاق</label>
          <select id="o-scope" name="scope" className="field" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="platform">كوبون المنصة (كل البائعين)</option>
            <option value="seller">كوبون خاص ببائع معين</option>
          </select>
        </div>
        {scope === "seller" ? (
          <div>
            <label className="label" htmlFor="o-seller">البائع *</label>
            <select id="o-seller" name="sellerId" className="field" required={scope === "seller"} defaultValue="">
              <option value="" disabled>اختر البائع</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>{s.displayName}</option>
              ))}
            </select>
          </div>
        ) : null}
        <div>
          <label className="label" htmlFor="o-type">نوع الخصم</label>
          <select id="o-type" name="discountType" className="field" defaultValue="percent">
            <option value="percent">نسبة مئوية %</option>
            <option value="fixed">مبلغ ثابت (ج.م)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="o-value">القيمة *</label>
          <input id="o-value" name="value" type="number" min="1" step="0.5" required className="field" placeholder="15" />
        </div>
        <div>
          <label className="label" htmlFor="o-min">الحد الأدنى للشراء (ج.م)</label>
          <input id="o-min" name="minPurchaseEgp" type="number" min="0" className="field" placeholder="0" />
        </div>
        <div>
          <label className="label" htmlFor="o-cap">حد الخصم الأقصى (للنسبة)</label>
          <input id="o-cap" name="maxDiscountEgp" type="number" min="0" className="field" placeholder="بدون" />
        </div>
        <div>
          <label className="label" htmlFor="o-limit">عدد الاستخدامات الكلي</label>
          <input id="o-limit" name="usageLimit" type="number" min="1" className="field" placeholder="غير محدود" />
        </div>
        <div>
          <label className="label" htmlFor="o-start">تاريخ البداية</label>
          <input id="o-start" name="startsAt" type="date" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="o-exp">تاريخ النهاية</label>
          <input id="o-exp" name="expiresAt" type="date" className="field" />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="label" htmlFor="o-desc">وصف داخلي للكوبون</label>
          <input id="o-desc" name="description" className="field" maxLength={300} placeholder="مثلاً: حملة افتتاح السوق" />
        </div>
      </div>
      <FieldError message={state && !state.ok ? state.error : null} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-flame btn-lg">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <BadgeCheck className="size-5" />} إنشاء الكوبون
        </button>
      </div>
    </form>
  );
}

export function OwnerCouponRowActions({ couponId, active }: { couponId: string; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => {
          await setOwnerCouponStatusAction(couponId, active ? "disabled" : "active");
          router.refresh();
        })}
        className={`grid size-9 place-items-center rounded-full border-2 border-ink shadow-hard-sm transition hover:-translate-y-0.5 ${active ? "bg-peach" : "bg-mint"}`}
        title={active ? "إيقاف الكوبون" : "تفعيل الكوبون"}
      >
        {active ? <Ban className="size-4" /> : <BadgeCheck className="size-4" />}
      </button>
      <DeleteIconButton onDelete={() => deleteOwnerCouponAction(couponId)} label="حذف الكوبون" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Marketplace settings (default commission etc.)
// ---------------------------------------------------------------------------

export function MarketplaceSettingsForm({ settings }: { settings: MarketplaceSettings }) {
  const [state, formAction, pending] = useActionState(saveMarketplaceSettingsAction, null);
  useRefreshAfterOk(state);

  return (
    <form action={formAction} className="card flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-lime shadow-hard-sm"><Store className="size-6" /></span>
        <div>
          <h2 className="font-display text-3xl">إعدادات السوق والعمولات</h2>
          <p className="text-sm font-bold text-ink-soft">العمولة الافتراضية تطبق على كل بائع لم تُحدد له عمولة خاصة.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="commissionPercent">عمولة المنصة الافتراضية %</label>
          <input id="commissionPercent" name="commissionPercent" type="number" min="0" max="90" step="0.5" required className="field" defaultValue={settings.commissionPercent} />
          <p className="mt-1 text-xs font-bold text-muted">مثال: 15% من سعر 200 ج.م = 30 ج.م للمنصة و170 ج.م للبائع.</p>
        </div>
        <div>
          <label className="label" htmlFor="minWithdrawalEgp">الحد الأدنى للسحب (ج.م)</label>
          <input id="minWithdrawalEgp" name="minWithdrawalEgp" type="number" min="1" required className="field" defaultValue={settings.minWithdrawalEgp} />
        </div>
        <div>
          <label className="label" htmlFor="supportWhatsapp">واتساب الدعم (اختياري)</label>
          <input id="supportWhatsapp" name="supportWhatsapp" dir="ltr" className="field" defaultValue={settings.supportWhatsapp} placeholder="201xxxxxxxxx" />
        </div>
        <div className="sm:col-span-3">
          <label className="label" htmlFor="paymentInstructions">تعليمات الدفع اليدوي للعملاء</label>
          <textarea id="paymentInstructions" name="paymentInstructions" className="field min-h-24" maxLength={2000} defaultValue={settings.paymentInstructions} />
        </div>
        <div className="flex flex-wrap gap-6 sm:col-span-3">
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" name="requireProductApproval" value="true" defaultChecked={settings.requireProductApproval} className="size-5 accent-[#ff5a36]" />
            مراجعة المنتجات قبل النشر
          </label>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" name="requireSellerApproval" value="true" defaultChecked={settings.requireSellerApproval} className="size-5 accent-[#ff5a36]" />
            موافقة المالك على البائعين
          </label>
        </div>
      </div>

      <FieldError message={state && !state.ok ? state.error : null} />
      {state?.ok ? <p className="rounded-xl border-2 border-ink bg-mint px-3 py-2 text-sm font-bold">تم حفظ الإعدادات</p> : null}
      <div>
        <button type="submit" disabled={pending} className="btn btn-ink btn-lg">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle2 className="size-5" />} حفظ الإعدادات
        </button>
      </div>
    </form>
  );
}
