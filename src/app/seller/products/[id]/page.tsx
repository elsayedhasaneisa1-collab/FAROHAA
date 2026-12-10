import { notFound, redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { Flash, PageTitle, StatusChip } from "@/components/market/ui";
import { ProductForm } from "@/components/market/product-form";
import { getActiveCategories } from "@/lib/market-queries";
import { getCurrentSeller, PRODUCT_STATUS_LABELS, UUID_RE } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
type Params = Promise<{ id: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function EditProductPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getCurrentSeller();
  if (!ctx) redirect("/sell");
  if (!UUID_RE.test(id)) notFound();
  // Ownership enforced in the query: a seller can never open another seller's product.
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.sellerId, ctx.seller.id), isNull(products.deletedAt)))
    .limit(1);
  if (!product) notFound();
  const categories = await getActiveCategories();
  const st = PRODUCT_STATUS_LABELS[product.status] ?? { label: product.status, tone: "bg-white" };
  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker="تعديل منتج" title={product.title}>
        <StatusChip {...st} />
      </PageTitle>
      {product.rejectionReason ? <p className="card mb-6 bg-rose p-4 font-bold">ملاحظة الإدارة: {product.rejectionReason}</p> : null}
      <ProductForm product={product} categories={categories} />
    </div>
  );
}
