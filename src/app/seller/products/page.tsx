import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Eye, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { db } from "@/db";
import { products } from "@/db/schema";
import { SubmitButton } from "@/components/market/client";
import { EmptyState, Flash, PageTitle, StatusChip } from "@/components/market/ui";
import { deleteProductAction, setProductPauseAction } from "@/app/seller/actions";
import { effectivePriceCents, formatMoney, getCurrentSeller, isSaleActive, PRODUCT_STATUS_LABELS } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SellerProducts({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  const list = await db
    .select()
    .from(products)
    .where(and(eq(products.sellerId, ctx.seller.id), isNull(products.deletedAt)))
    .orderBy(desc(products.createdAt));

  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker="إدارة المنتجات" title="هداياك الرقمية">
        <Link href="/seller/products/new" className="btn btn-flame"><Plus className="size-4" /> هدية جديدة</Link>
      </PageTitle>
      {list.length ? (
        <div className="grid gap-4">
          {list.map((p) => {
            const st = PRODUCT_STATUS_LABELS[p.status] ?? { label: p.status, tone: "bg-white" };
            return (
              <article key={p.id} className="card flex flex-wrap items-center gap-4 bg-white p-4">
                {p.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.images[0]} alt="" className="size-20 rounded-2xl border-2 border-ink object-cover" />
                ) : <span className="grid size-20 place-items-center rounded-2xl border-2 border-ink bg-paper text-3xl">🎁</span>}
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl leading-tight">{p.title}</p>
                  <p className="font-bold tabular-nums">
                    {formatMoney(effectivePriceCents(p))}
                    {isSaleActive(p) ? <span className="ms-2 text-sm text-muted line-through">{formatMoney(p.priceCents)}</span> : null}
                    <span className="ms-3 text-sm text-muted">{p.salesCount} مبيعات</span>
                  </p>
                  {p.status === "rejected" && p.rejectionReason ? <p className="mt-1 text-sm font-bold text-flame">سبب الرفض: {p.rejectionReason}</p> : null}
                  {p.status === "paused" && p.rejectionReason ? <p className="mt-1 text-sm font-bold text-flame">ملاحظة الإدارة: {p.rejectionReason}</p> : null}
                </div>
                <StatusChip {...st} />
                <div className="flex flex-wrap gap-2">
                  {p.status === "approved" ? <Link href={`/marketplace/${p.slug}`} target="_blank" className="btn btn-white btn-sm"><Eye className="size-4" /> عرض</Link> : null}
                  <Link href={`/seller/products/${p.id}`} className="btn btn-white btn-sm"><Pencil className="size-4" /> تعديل</Link>
                  {p.status === "approved" || p.status === "paused" ? (
                    <form action={setProductPauseAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="pause" value={p.status === "approved" ? "1" : "0"} />
                      <SubmitButton className="btn btn-lilac btn-sm">{p.status === "approved" ? <><Pause className="size-4" /> إيقاف</> : <><Play className="size-4" /> استئناف</>}</SubmitButton>
                    </form>
                  ) : null}
                  <form action={deleteProductAction}>
                    <input type="hidden" name="id" value={p.id} />
                    <SubmitButton className="btn btn-white btn-sm" confirm="حذف المنتج نهائياً من متجرك؟ (سجل الطلبات السابقة يبقى محفوظاً)"><Trash2 className="size-4" /> حذف</SubmitButton>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title="لا توجد منتجات بعد" hint="أضف أول هدية رقمية وستظهر في السوق بعد موافقة الإدارة." action={<Link href="/seller/products/new" className="btn btn-lime">أضف هدية</Link>} />
      )}
    </div>
  );
}
