import { TicketPercent } from "lucide-react";
import { getSellerContext } from "@/lib/marketplace/access";
import { getSellerCoupons } from "@/lib/marketplace/queries";
import { PageHeader } from "@/components/marketplace/seller-ui";
import { Pill } from "@/components/marketplace/ui";
import { SellerCouponForm, SellerCouponRowActions } from "@/components/marketplace/seller-controls";
import { formatDate } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function SellerCouponsPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const coupons = await getSellerCoupons(ctx.seller.id);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-7">
      <PageHeader eyebrow="تسويق ومبيعات" title="كوبونات خصم المتجر" description="أنشئ كوبونات خاصة بمتجرك فقط: نسبة مئوية أو مبلغ ثابت، تاريخ صلاحية، وعدد استخدامات. تُطبَّق الخصومات على منتجاتك في صفحة الشراء ويُعرض السعر النهائي للعميل." />

      <SellerCouponForm />

      <section className="card overflow-hidden">
        <header className="flex items-center gap-2 border-b-2 border-ink bg-paper px-5 py-4">
          <TicketPercent className="size-5" />
          <h2 className="font-display text-2xl">كوبوناتي ({coupons.length})</h2>
        </header>
        {coupons.length === 0 ? (
          <p className="p-6 text-sm font-bold text-muted">لم تنشئ كوبونات بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b-2 border-ink/10 text-start">
                  <th className="px-4 py-3 text-start font-display">الكود</th>
                  <th className="px-4 py-3 text-start font-display">الخصم</th>
                  <th className="px-4 py-3 text-start font-display">الاستخدام</th>
                  <th className="px-4 py-3 text-start font-display">الصلاحية</th>
                  <th className="px-4 py-3 text-start font-display">الحالة</th>
                  <th className="px-4 py-3 text-end font-display">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink/10">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3.5"><span dir="ltr" className="rounded-lg border-2 border-ink bg-lime px-2 py-1 font-black tracking-wider">{c.code}</span></td>
                    <td className="px-4 py-3.5 text-sm font-black">
                      {c.discountType === "percent" ? `${c.discountValue}%` : `${(c.discountValue / 100).toLocaleString("en-US")} ج.م`}
                      {c.minPurchaseCents > 0 ? <span className="block text-[11px] font-bold text-muted">حد أدنى {(c.minPurchaseCents / 100).toLocaleString("en-US")} ج.م</span> : null}
                    </td>
                    <td className="px-4 py-3.5 text-sm font-bold tabular-nums">{c.usedCount}{c.usageLimit != null ? ` / ${c.usageLimit}` : " / ∞"}</td>
                    <td className="px-4 py-3.5 text-xs font-bold">{c.expiresAt ? `حتى ${formatDate(c.expiresAt)}` : "بدون تاريخ"}</td>
                    <td className="px-4 py-3.5"><Pill tone={c.status === "active" ? "green" : "gray"}>{c.status === "active" ? "فعّال" : "موقوف"}</Pill></td>
                    <td className="px-4 py-3.5"><div className="flex justify-end"><SellerCouponRowActions couponId={c.id} active={c.status === "active"} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
