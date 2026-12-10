import type { Product, ProductCategory } from "@/db/schema";
import { saveProductAction } from "@/app/seller/actions";
import { SubmitButton } from "@/components/market/client";
import { OCCASIONS } from "@/lib/gifts";
import { TEMPLATES } from "@/lib/templates";

function toLocalInput(d: Date | null | undefined): string {
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const money = (c: number | null | undefined) => (c == null ? "" : String(c / 100));

export function ProductForm({ product, categories }: { product?: Product; categories: ProductCategory[] }) {
  return (
    <form action={saveProductAction} className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <section className="card grid gap-4 bg-white p-6">
        <h2 className="font-display text-2xl">بيانات الهدية</h2>
        <div><label className="label" htmlFor="title">اسم الهدية</label><input id="title" name="title" required minLength={3} maxLength={120} defaultValue={product?.title} className="field" /></div>
        <div><label className="label" htmlFor="description">الوصف</label><textarea id="description" name="description" required minLength={20} rows={6} defaultValue={product?.description} className="field" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="occasion">المناسبة</label>
            <select id="occasion" name="occasion" defaultValue={product?.occasion ?? "مناسبة خاصة"} className="field">
              {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="categoryId">التصنيف</label>
            <select id="categoryId" name="categoryId" defaultValue={product?.categoryId ?? ""} className="field">
              <option value="">بدون</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.nameAr}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="baseTemplate">القالب التفاعلي الذي يخصّصه المشتري</label>
          <select id="baseTemplate" name="baseTemplate" defaultValue={product?.baseTemplate ?? "royal"} className="field">
            {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name} — {t.tagline}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="features">المميزات (ميزة في كل سطر)</label><textarea id="features" name="features" rows={4} defaultValue={product?.features.join("\n")} className="field" placeholder={"صور متحركة\nموسيقى خلفية\nرسالة مخفية"} /></div>
        <div><label className="label" htmlFor="previewVideoUrl">رابط فيديو المعاينة (YouTube / Vimeo / MP4)</label><input id="previewVideoUrl" name="previewVideoUrl" type="url" dir="ltr" defaultValue={product?.previewVideoUrl} className="field" placeholder="https://youtu.be/…" /></div>
      </section>

      <div className="grid content-start gap-6">
        <section className="card grid gap-4 bg-white p-6">
          <h2 className="font-display text-2xl">السعر والعرض</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="price">السعر (ج.م)</label><input id="price" name="price" required inputMode="decimal" defaultValue={money(product?.priceCents)} className="field" placeholder="200" /></div>
            <div><label className="label" htmlFor="salePrice">سعر التخفيض</label><input id="salePrice" name="salePrice" inputMode="decimal" defaultValue={money(product?.salePriceCents)} className="field" placeholder="اختياري" /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="saleStartsAt">بداية العرض</label><input id="saleStartsAt" name="saleStartsAt" type="datetime-local" defaultValue={toLocalInput(product?.saleStartsAt)} className="field" /></div>
            <div><label className="label" htmlFor="saleEndsAt">نهاية العرض</label><input id="saleEndsAt" name="saleEndsAt" type="datetime-local" defaultValue={toLocalInput(product?.saleEndsAt)} className="field" /></div>
          </div>
        </section>

        <section className="card grid gap-4 bg-white p-6">
          <h2 className="font-display text-2xl">الصور والتصميمات</h2>
          {product?.images.length ? (
            <div className="grid grid-cols-4 gap-2">
              {product.images.map((src) => (
                <label key={src} className="relative block cursor-pointer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="aspect-square w-full rounded-xl border-2 border-ink object-cover" />
                  <span className="absolute inset-x-1 bottom-1 flex items-center gap-1 rounded-lg bg-white/90 px-1 text-xs font-bold"><input type="checkbox" name="keepImages" value={src} defaultChecked /> إبقاء</span>
                </label>
              ))}
            </div>
          ) : null}
          <div><label className="label" htmlFor="images">صور المعاينة (حتى 8)</label><input id="images" name="images" type="file" accept="image/*" multiple className="field" /></div>
          {product?.designFiles.length ? (
            <ul className="grid gap-1 text-sm font-bold">
              {product.designFiles.map((src, i) => (
                <li key={src} className="flex items-center gap-2"><input type="checkbox" name="keepDesigns" value={src} defaultChecked /> <a href={src} target="_blank" rel="noreferrer" className="underline">ملف تصميم {i + 1}</a></li>
              ))}
            </ul>
          ) : null}
          <div>
            <label className="label" htmlFor="designs">ملفات التصميم والقوالب القابلة للتخصيص (صور عالية الجودة)</label>
            <input id="designs" name="designs" type="file" accept="image/*" multiple className="field" />
            <p className="mt-1 text-xs font-semibold text-muted">تظهر للمشتري للتحميل بعد تأكيد الدفع فقط.</p>
          </div>
        </section>

        <div className="card grid gap-3 bg-lime p-5">
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" name="isOneTime" value="1" defaultChecked={product?.isOneTime} /> نسخة واحدة لكل عميل (ترخيص شخصي)
          </label>
          <p className="text-sm font-bold">أي تعديل على المنتج يُرسل لمراجعة الإدارة قبل نشره. ملف التصميم الأول هو ملف التسليم المدفوع (رابط موقّع 60 ثانية).</p>
          <SubmitButton name="intent" value="submit" className="btn btn-ink btn-lg">إرسال للمراجعة والنشر</SubmitButton>
          <SubmitButton name="intent" value="draft" className="btn btn-white">حفظ كمسودة</SubmitButton>
        </div>
      </div>
    </form>
  );
}
