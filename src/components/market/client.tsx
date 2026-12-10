"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import { BadgePercent, Loader2, ShoppingBag } from "lucide-react";
import { createOrderAction, previewCouponAction, type CouponPreview } from "@/app/market-actions";

export function SubmitButton({
  children,
  className = "btn btn-flame",
  name,
  value,
  confirm,
  formAction,
}: {
  children: React.ReactNode;
  className?: string;
  name?: string;
  value?: string;
  confirm?: string;
  formAction?: (fd: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      formAction={formAction}
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

/** Buy box: live coupon preview (server-validated) + order creation. */
export function BuyBox({ productId, priceLabel, isLoggedIn, back, disabled }: { productId: string; priceLabel: string; isLoggedIn: boolean; back: string; disabled?: string }) {
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<CouponPreview | null>(null);
  const [checking, startCheck] = useTransition();

  if (!isLoggedIn) {
    return (
      <Link href={`/login?next=${encodeURIComponent(back)}`} className="btn btn-flame btn-lg w-full">
        <ShoppingBag className="size-5" /> سجّل دخول للشراء
      </Link>
    );
  }
  if (disabled) return <p className="card bg-paper-2 p-4 text-center font-bold">{disabled}</p>;

  return (
    <form action={createOrderAction} className="grid gap-3">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="back" value={back} />
      <label className="label" htmlFor="coupon">كود خصم (اختياري)</label>
      <div className="flex gap-2">
        <input
          id="coupon"
          name="coupon"
          dir="ltr"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setPreview(null);
          }}
          className="field min-w-0 flex-1 uppercase"
          placeholder="FARHA10"
        />
        <button
          type="button"
          className="btn btn-white"
          disabled={!code || checking}
          onClick={() => startCheck(async () => setPreview(await previewCouponAction(productId, code)))}
        >
          {checking ? <Loader2 className="size-4 animate-spin" /> : <BadgePercent className="size-4" />} تطبيق
        </button>
      </div>
      {preview ? (
        preview.ok ? (
          <div className="rounded-2xl border-2 border-ink bg-mint p-3 font-bold">
            <p className="flex justify-between"><span>السعر</span><span>{priceLabel}</span></p>
            <p className="flex justify-between text-flame"><span>خصم {preview.code}</span><span>− {preview.discountLabel}</span></p>
            <p className="mt-1 flex justify-between border-t-2 border-dashed border-ink pt-1 text-lg"><span>الإجمالي النهائي</span><span>{preview.finalLabel}</span></p>
          </div>
        ) : (
          <p className="rounded-2xl border-2 border-ink bg-rose p-3 text-sm font-bold">{preview.error}</p>
        )
      ) : null}
      <label className="label" htmlFor="note">ملاحظة للبائع (اختياري)</label>
      <textarea id="note" name="note" rows={2} maxLength={500} className="field" placeholder="مثال: الهدية لعيد ميلاد أختي" />
      <SubmitButton className="btn btn-flame btn-lg w-full">
        <ShoppingBag className="size-5" /> اشترِ الآن
      </SubmitButton>
      <p className="text-center text-xs font-semibold text-muted">السعر والخصم والعمولة تُحسب على الخادم عند إنشاء الطلب.</p>
    </form>
  );
}

export function SideNav({ items, footer }: { items: { href: string; label: string; icon: React.ReactNode }[]; footer?: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <nav className="flex max-w-full gap-2 overflow-x-auto overscroll-x-contain pb-1 lg:flex-col lg:overflow-visible">
      {items.map((item) => {
        const active = item.href === pathname || (item.href !== "/seller" && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex shrink-0 items-center gap-3 rounded-2xl border-2 px-4 py-3 font-bold transition ${
              active ? "border-ink bg-lime shadow-hard-sm" : "border-transparent hover:border-ink hover:bg-paper"
            }`}
          >
            {item.icon}
            {item.label}
          </Link>
        );
      })}
      {footer}
    </nav>
  );
}
