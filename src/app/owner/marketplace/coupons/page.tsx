import { desc } from "drizzle-orm";
import { db } from "@/db";
import { sellers } from "@/db/schema";
import { PageHeader } from "@/components/marketplace/seller-ui";
import { Pill } from "@/components/marketplace/ui";
import { OwnerCouponForm, OwnerCouponRowActions } from "@/components/marketplace/admin-controls";
import { getAdminCoupons } from "@/lib/marketplace/queries";
import { formatDate } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function OwnerCouponsPage() {
  const [couponRows, sellerRows] = await Promise.all([
    getAdminCoupons(300),
    db.select({ id: sellers.id, displayName: sellers.displayName }).from(sellers).orderBy(desc(sellers.createdAt)).limit(300),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="التسويق والخصومات" title="إدارة الكوبونات" description="أنشئ كوبونات عامة للمنصة كلها أو كوبونات خاصة ببائع معين، بنسبة مئوية أو مبلغ ثابت، مع تاريخ صلاحية وعدد استخدامات وحد أدنى للشراء. الخصم يُحسب على الخادم ويظهر للعميل قبل تأكيد الطلب." />

      <OwnerCouponForm sellers={sellerRows} />

      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-paper px-5 py-4">
          <h2 className="font-display text-2xl">كل الكوبونات ({couponRows.length})</h2>
        </header>
        {couponRows.length === 0 ? (
          <p className="p-6 text-sm font-bold text-muted">لا توجد كوبونات بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr className="border-b-2 border-ink/10">
                  <th className="px-4 py-3 text-start font-display">الكود</th>
                  <th className="px-4 py-3 text-start font-display">النطاق</th>
                  <th className="px-4 py-3 text-start font-display">الخصم</th>
                  <th className="px-4 py-3 text-start font-display">الشروط</th>
                  <th className="px-4 py-3 text-start font-display">الاستخدام</th>
                  <th className="px-4 py-3 text-start font-display">الصلاحية</th>
                  <th className="px-4 py-3 text-start font-display">الحالة</th>
                  <th className="px-4 py-3 text-end font-display">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-ink/10">
                {couponRows.map(({ coupon, sellerName }) => (
                  <tr key={coupon.id}>
                    <td className="px-4 py-3.5"><span dir="ltr" className="rounded-lg border-2 border-ink bg-lime px-2 py-1 font-black tracking-wider">{coupon.code}</span>{coupon.description ? <span className="mt-1 block max-w-44 truncate text-[11px] font-semibold text-muted">{coupon.description}</span> : null}</td>
                    <td className="px-4 py-3.5"><Pill tone={coupon.scope === "platform" ? "purple" : "blue"}>{coupon.scope === "platform" ? "المنصة" : `بائع: ${sellerName ?? "—"}`}</Pill></td>
                    <td className="px-4 py-3.5 text-sm font-black">
                      {coupon.discountType === "percent" ? `${coupon.discountValue}%` : `${(coupon.discountValue / 100).toLocaleString("en-US")} ج.م`}
                      {coupon.maxDiscountCents > 0 ? <span className="block text-[11px] font-bold text-muted">حد أقصى {(coupon.maxDiscountCents / 100).toLocaleString("en-US")} ج.م</span> : null}
                    </td>
                    <td className="px-4 py-3.5 text-[11px] font-bold text-ink-soft">
                      {coupon.minPurchaseCents > 0 ? <span className="block">حد أدنى {(coupon.minPurchaseCents / 100).toLocaleString("en-US")} ج.م</span> : null}
                      {coupon.productIds.length > 0 ? <span className="block">منتجات محددة: {coupon.productIds.length}</span> : <span className="block">كل المنتجات المشمولة</span>}
                    </td>
                    <td className="px-4 py-3.5 text-sm font-black tabular-nums">{coupon.usedCount}{coupon.usageLimit != null ? ` / ${coupon.usageLimit}` : " / ∞"}</td>
                    <td className="px-4 py-3.5 text-[11px] font-bold">{coupon.expiresAt ? formatDate(coupon.expiresAt) : "بدون انتهاء"}</td>
                    <td className="px-4 py-3.5"><Pill tone={coupon.status === "active" ? "green" : "gray"}>{coupon.status === "active" ? "فعّال" : "موقوف"}</Pill></td>
                    <td className="px-4 py-3.5"><div className="flex justify-end"><OwnerCouponRowActions couponId={coupon.id} active={coupon.status === "active"} /></div></td>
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
