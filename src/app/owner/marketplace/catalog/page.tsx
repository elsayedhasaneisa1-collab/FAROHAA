import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { productCategories, products, sellers, stores } from "@/db/schema";
import { PageHeader } from "@/components/marketplace/seller-ui";
import { Pill, productStatusTone } from "@/components/marketplace/ui";
import { ProductModerationActions } from "@/components/marketplace/admin-controls";
import { formatDateTime, formatEgp, PRODUCT_STATUS_LABEL } from "@/lib/marketplace/format";

export const dynamic = "force-dynamic";

export default async function OwnerCatalogPage() {
  const rows = await db
    .select({ product: products, sellerName: sellers.displayName, storeName: stores.name, categoryName: productCategories.nameAr })
    .from(products)
    .innerJoin(sellers, eq(products.sellerId, sellers.id))
    .innerJoin(stores, eq(products.storeId, stores.id))
    .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
    .orderBy(desc(products.createdAt))
    .limit(300);

  const pending = rows.filter((r) => r.product.status === "pending");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="مراقبة الجودة" title="مراجعة المنتجات والمتاجر" description="وافق على منتجات البائعين قبل نشرها، أو ارفضها مع ذكر السبب، أو أرشفها. كل إجراء يُسجَّل في سجل التدقيق ويظهر للبائع في لوحته." />

      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-peach/60 px-5 py-4">
          <h2 className="font-display text-2xl">منتجات بانتظار الموافقة ({pending.length})</h2>
        </header>
        {pending.length === 0 ? (
          <p className="p-6 text-sm font-bold text-muted">لا توجد منتجات معلقة. منتجات البائعين الجديدة والتعديلات تظهر هنا.</p>
        ) : (
          <ul className="divide-y-2 divide-ink/10">
            {pending.map(({ product, sellerName, categoryName }) => (
              <li key={product.id} className="flex flex-col gap-4 p-5 xl:flex-row xl:items-start xl:justify-between">
                <div className="flex min-w-0 gap-4">
                  <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-ink bg-paper text-4xl">
                    {product.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.coverUrl} alt={product.title} className="h-full w-full object-cover" />
                    ) : "🎁"}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-2xl leading-tight">{product.title}</p>
                    <p className="mt-0.5 text-xs font-black text-ink-soft">{sellerName} · {categoryName ?? "بدون تصنيف"} · {formatDateTime(product.createdAt)}</p>
                    {product.subtitle ? <p className="mt-1 line-clamp-2 max-w-2xl text-sm font-semibold leading-7 text-ink-soft">{product.subtitle}</p> : null}
                    <p className="mt-1 text-sm font-black tabular-nums">
                      {formatEgp(product.discountPriceCents > 0 && product.discountPriceCents < product.priceCents ? product.discountPriceCents : product.priceCents)}
                      {product.discountPriceCents > 0 && product.discountPriceCents < product.priceCents ? <span className="ms-2 text-xs font-bold text-muted line-through">{formatEgp(product.priceCents)}</span> : null}
                    </p>
                    {product.features.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {product.features.slice(0, 4).map((f, i) => <span key={i} className="chip bg-paper !text-[11px]">{f}</span>)}
                      </div>
                    ) : null}
                  </div>
                </div>
                <ProductModerationActions productId={product.id} status={product.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card overflow-hidden">
        <header className="border-b-2 border-ink bg-paper px-5 py-4">
          <h2 className="font-display text-2xl">كل المنتجات ({rows.length})</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px]">
            <thead>
              <tr className="border-b-2 border-ink/10">
                <th className="px-4 py-3 text-start font-display">المنتج</th>
                <th className="px-4 py-3 text-start font-display">البائع / المتجر</th>
                <th className="px-4 py-3 text-start font-display">السعر</th>
                <th className="px-4 py-3 text-start font-display">الحالة</th>
                <th className="px-4 py-3 text-start font-display">مبيعات / تقييم</th>
                <th className="px-4 py-3 text-end font-display">مراجعة</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink/10">
              {rows.map(({ product, sellerName, storeName }) => (
                <tr key={product.id}>
                  <td className="px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-ink bg-paper text-xl">
                        {product.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.coverUrl} alt="" className="h-full w-full object-cover" />
                        ) : "🎁"}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black">{product.title}</p>
                        <p className="truncate text-[11px] font-semibold text-muted" dir="ltr">/marketplace/product/{product.slug}</p>
                        {product.status === "rejected" && product.rejectionReason ? <p className="max-w-52 truncate text-[11px] font-black text-flame">{product.rejectionReason}</p> : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-bold">{sellerName}<span className="block text-[11px] text-muted">{storeName}</span></td>
                  <td className="px-4 py-3.5 text-sm font-black tabular-nums">{formatEgp(product.priceCents)}</td>
                  <td className="px-4 py-3.5"><Pill tone={productStatusTone(product.status)}>{PRODUCT_STATUS_LABEL[product.status] ?? product.status}</Pill>{!product.isActive ? <Pill tone="gray" className="mt-1">متوقف</Pill> : null}</td>
                  <td className="px-4 py-3.5 text-xs font-black tabular-nums">{product.salesCount} عملية<span className="block text-[11px] font-bold text-muted">{(product.ratingAvg / 100).toFixed(1)} ★ ({product.reviewsCount})</span></td>
                  <td className="px-4 py-3.5"><div className="flex justify-end"><ProductModerationActions productId={product.id} status={product.status} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
