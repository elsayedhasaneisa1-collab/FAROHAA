import Link from "next/link";
import { Plus } from "lucide-react";
import { getSellerContext } from "@/lib/marketplace/access";
import { getSellerProducts } from "@/lib/marketplace/queries";
import { PageHeader, Td, Th } from "@/components/marketplace/seller-ui";
import { Pill, productStatusTone } from "@/components/marketplace/ui";
import { ProductRowActions } from "@/components/marketplace/seller-controls";
import { formatEgp, PRODUCT_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function SellerProductsPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const rows = await getSellerProducts(ctx.seller.id);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        eyebrow="إدارة المنتجات"
        title="منتجات المتجر"
        description="أنشئ هدايا رقمية جديدة، حدّد السعر وسعر التخفيض ومدة العرض، وارفع الصور وفيديو المعاينة والتصميمات القابلة للتخصيص. المنتجات الجديدة تُراجَع من الإدارة قبل النشر."
        actions={<Link href="/seller/products/new" className="btn btn-flame"><Plus className="size-4" /> منتج جديد</Link>}
      />

      {rows.length === 0 ? (
        <div className="card grid place-items-center gap-4 p-12 text-center">
          <span className="text-6xl">🎁</span>
          <h2 className="font-display text-3xl">لم تضف أي منتج بعد</h2>
          <p className="max-w-md text-sm font-bold leading-7 text-ink-soft">ابدأ بإضافة أول هدية رقمية: الاسم والوصف والصور والفيديو والسعر والتصميمات القابلة للتخصيص.</p>
          <Link href="/seller/products/new" className="btn btn-ink btn-lg"><Plus className="size-5" /> إنشاء أول منتج</Link>
        </div>
      ) : (
        <div className="card overflow-x-auto !rounded-[1.5rem]">
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="border-b-2 border-ink bg-paper">
                <Th>المنتج</Th>
                <Th>السعر</Th>
                <Th>الحالة</Th>
                <Th>المبيعات</Th>
                <Th>التقييم</Th>
                <Th className="text-end">إجراءات</Th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink/10">
              {rows.map(({ product, categoryName }) => {
                const activeSale = product.discountPriceCents > 0 && product.discountPriceCents < product.priceCents;
                return (
                  <tr key={product.id} className="transition hover:bg-paper/60">
                    <Td>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-ink bg-paper text-2xl">
                          {product.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={product.coverUrl} alt={product.title} className="h-full w-full object-cover" />
                          ) : "🎁"}
                        </span>
                        <div className="min-w-0">
                          <Link href={`/seller/products/${product.id}/edit`} className="block truncate font-black hover:text-flame">{product.title}</Link>
                          <p className="truncate text-xs font-bold text-muted">{categoryName ?? "بدون تصنيف"} · <span dir="ltr">/marketplace/product/{product.slug}</span></p>
                          {product.status === "rejected" && product.rejectionReason ? (
                            <p className="mt-0.5 line-clamp-1 text-[11px] font-black text-flame">سبب الرفض: {product.rejectionReason}</p>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <span className="font-black tabular-nums">{formatEgp(activeSale ? product.discountPriceCents : product.priceCents)}</span>
                      {activeSale ? <span className="block text-[11px] font-bold text-muted line-through tabular-nums">{formatEgp(product.priceCents)}</span> : null}
                    </Td>
                    <Td>
                      <Pill tone={productStatusTone(product.status)}>{PRODUCT_STATUS_LABEL[product.status] ?? product.status}</Pill>
                      {!product.isActive && product.status === "approved" ? <Pill tone="gray" className="mt-1">متوقف</Pill> : null}
                    </Td>
                    <Td><span className="font-black tabular-nums">{product.salesCount}</span></Td>
                    <Td><span className="font-black tabular-nums">{(product.ratingAvg / 100).toFixed(1)} ★</span><span className="block text-[11px] text-muted">{product.reviewsCount} تقييم</span></Td>
                    <Td>
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/seller/products/${product.id}/edit`} className="btn btn-white btn-sm">تعديل</Link>
                        <ProductRowActions productId={product.id} active={product.isActive} approved={product.status === "approved"} />
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
