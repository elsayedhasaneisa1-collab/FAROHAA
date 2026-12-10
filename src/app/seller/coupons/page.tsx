import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { coupons, products } from "@/db/schema";
import { SubmitButton } from "@/components/market/client";
import { Flash, PageTitle } from "@/components/market/ui";
import { saveSellerCouponAction, toggleSellerCouponAction } from "@/app/seller/actions";
import { formatDateAr, formatMoney, getCurrentSeller } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SellerCoupons({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  const [list, myProducts] = await Promise.all([
    db.select().from(coupons).where(eq(coupons.sellerId, ctx.seller.id)).orderBy(desc(coupons.createdAt)),
    db.select({ id: products.id, title: products.title }).from(products).where(and(eq(products.sellerId, ctx.seller.id), isNull(products.deletedAt))),
  ]);
  const titles = new Map(myProducts.map((p) => [p.id, p.title]));

  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker="الكوبونات" title="كوبونات متجرك" />
      <p className="card mb-6 bg-paper-2 p-4 text-sm font-bold">خصم كوبونات المتجر يتحمله المتجر: تُحسب عمولة المنصة على المبلغ المدفوع بعد الخصم.</p>
      <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
        <form action={saveSellerCouponAction} className="card grid content-start gap-3 bg-white p-5">
          <h2 className="font-display text-2xl">كوبون جديد</h2>
          <div><label className="label">الكود</label><input name="code" required dir="ltr" className="field uppercase" placeholder="EID20" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">النوع</label><select name="discountType" className="field"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت</option></select></div>
            <div><label className="label">القيمة</label><input name="value" required inputMode="decimal" className="field" placeholder="20" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">الحد الأدنى للشراء</label><input name="minOrder" inputMode="decimal" className="field" placeholder="0" /></div>
            <div><label className="label">أقصى خصم</label><input name="maxDiscount" inputMode="decimal" className="field" placeholder="اختياري" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">يبدأ</label><input name="startsAt" type="datetime-local" className="field" /></div>
            <div><label className="label">ينتهي</label><input name="expiresAt" type="datetime-local" className="field" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">عدد الاستخدامات</label><input name="maxUses" inputMode="numeric" className="field" placeholder="غير محدود" /></div>
            <div><label className="label">لكل عميل</label><input name="maxUsesPerUser" inputMode="numeric" defaultValue="1" className="field" /></div>
          </div>
          {myProducts.length ? (
            <fieldset>
              <legend className="label">المنتجات المشمولة (اتركها فارغة = كل منتجاتك)</legend>
              <div className="grid max-h-40 gap-1 overflow-y-auto rounded-2xl border-2 border-ink p-3">
                {myProducts.map((p) => <label key={p.id} className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="productIds" value={p.id} /> {p.title}</label>)}
              </div>
            </fieldset>
          ) : null}
          <SubmitButton className="btn btn-flame">إنشاء الكوبون</SubmitButton>
        </form>

        <section className="grid content-start gap-3">
          {list.map((c) => (
            <article key={c.id} className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${c.isActive ? "bg-white" : "bg-paper-2"}`}>
              <div className="min-w-0">
                <p dir="ltr" className="text-start font-display text-2xl">{c.code}</p>
                <p className="font-bold">{c.discountType === "percent" ? `${c.value}%` : formatMoney(c.value)} خصم{c.minOrderCents ? ` · حد أدنى ${formatMoney(c.minOrderCents)}` : ""}</p>
                <p className="text-xs text-muted">
                  استُخدم {c.usedCount}{c.maxUses ? ` / ${c.maxUses}` : ""} · ينتهي {formatDateAr(c.expiresAt)}
                  {c.productIds.length ? ` · ${c.productIds.map((id) => titles.get(id) ?? "").filter(Boolean).join("، ")}` : " · كل المنتجات"}
                </p>
              </div>
              <form action={toggleSellerCouponAction}>
                <input type="hidden" name="id" value={c.id} />
                <SubmitButton className={`btn btn-sm ${c.isActive ? "btn-white" : "btn-lime"}`}>{c.isActive ? "إيقاف" : "تفعيل"}</SubmitButton>
              </form>
            </article>
          ))}
          {!list.length ? <p className="card bg-white p-5 font-bold text-muted">لا توجد كوبونات بعد.</p> : null}
        </section>
      </div>
    </div>
  );
}
