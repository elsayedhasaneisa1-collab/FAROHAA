import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/market/client";
import { Flash, PageTitle } from "@/components/market/ui";
import { updateStoreAction } from "@/app/seller/actions";
import { getCurrentSeller } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function StoreSettings({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  const { store, seller } = ctx;
  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker="إعدادات المتجر" title="هوية متجرك" />
      <form action={updateStoreAction} className="grid gap-6 lg:grid-cols-2">
        <section className="card grid content-start gap-4 bg-white p-6">
          <div><label className="label">اسم المتجر</label><input name="name" required minLength={2} maxLength={60} defaultValue={store.name} className="field" /></div>
          <div><label className="label">رابط المتجر</label><p dir="ltr" className="field bg-paper text-start">/stores/{store.slug}</p></div>
          <div><label className="label">وصف المتجر</label><textarea name="description" rows={6} maxLength={1500} defaultValue={store.description} className="field" /></div>
        </section>
        <section className="grid content-start gap-6">
          <div className="card grid gap-4 bg-white p-6">
            <div className="flex items-center gap-4">
              {store.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={store.logoUrl} alt="" className="size-20 rounded-2xl border-2 border-ink object-cover" />
              ) : <span className="grid size-20 place-items-center rounded-2xl border-2 border-ink bg-lime text-3xl">🏪</span>}
              <div className="flex-1"><label className="label">الشعار</label><input type="file" name="logo" accept="image/*" className="field" /></div>
            </div>
            <div><label className="label">صورة الغلاف</label><input type="file" name="banner" accept="image/*" className="field" /></div>
          </div>
          <div className="card grid gap-4 bg-white p-6">
            <h2 className="font-display text-2xl">بيانات استلام الأرباح</h2>
            <select name="payoutMethod" defaultValue={seller.payoutMethod || "instapay"} className="field">
              <option value="instapay">InstaPay</option>
              <option value="vodafone_cash">فودافون كاش</option>
              <option value="bank_transfer">تحويل بنكي</option>
            </select>
            <textarea name="payoutDetails" rows={2} defaultValue={seller.payoutDetails} className="field" placeholder="رقم المحفظة / IBAN / اسم صاحب الحساب" />
          </div>
          <SubmitButton className="btn btn-flame btn-lg">حفظ</SubmitButton>
        </section>
      </form>
    </div>
  );
}
