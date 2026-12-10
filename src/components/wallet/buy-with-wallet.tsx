"use client";

import Link from "next/link";
import { Loader2, Wallet } from "lucide-react";
import { useFormStatus } from "react-dom";
import { buyWithWalletAction } from "@/app/wallet-actions";

function BuyButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-flame btn-lg w-full">
      {pending ? <Loader2 className="size-5 animate-spin" /> : <Wallet className="size-5" />}
      {pending ? "جارٍ الخصم…" : label}
    </button>
  );
}

/**
 * One server-generated idempotency key per render (avoids SSR/client hydration mismatch).
 * The DB replays the original result for duplicate keys, and the button locks during submit.
 */
export function BuyWithWallet({
  productId,
  slug,
  priceLabel,
  balance,
  isLoggedIn,
  isOwnProduct = false,
  idempotencyKey,
}: {
  productId: string;
  slug: string;
  priceLabel: string;
  balance: number;
  isLoggedIn: boolean;
  isOwnProduct?: boolean;
  idempotencyKey: string;
}) {
  if (!isLoggedIn) {
    return (
      <Link href={`/login?next=${encodeURIComponent(`/marketplace/${slug}`)}`} className="btn btn-flame btn-lg w-full">
        <Wallet className="size-5" /> سجّل دخول للشراء من الرصيد
      </Link>
    );
  }

  if (isOwnProduct) {
    return <p className="rounded-2xl border-2 border-ink bg-paper-2 p-4 text-center font-bold">هذا منتج من متجرك.</p>;
  }

  return (
    <form action={buyWithWalletAction} className="grid gap-2">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <div className="flex items-center justify-between rounded-2xl border-2 border-ink bg-lime px-3 py-2 font-bold">
        <span>رصيد المحفظة</span>
        <span className="tabular-nums">{balance.toFixed(2)} ج.م</span>
      </div>
      <BuyButton label={`اشترِ من الرصيد — ${priceLabel}`} />
      {balance <= 0 ? (
        <Link href="/wallet" className="text-center text-sm font-bold text-flame underline">
          الرصيد صفر؟ اشحن محفظتك أولاً (تحويل يدوي + مراجعة الإدارة)
        </Link>
      ) : null}
    </form>
  );
}
