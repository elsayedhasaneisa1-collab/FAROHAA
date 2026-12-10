import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { getSellerContext } from "@/lib/marketplace/access";
import { getActiveCategories } from "@/lib/marketplace/queries";
import { getActiveTemplates } from "@/lib/queries";
import { ProductForm, type ProductInitial } from "@/components/marketplace/seller-controls";
import { PageHeader } from "@/components/marketplace/seller-ui";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ id: string }> };

export default async function EditProductPage({ params }: Params) {
  const { id } = await params;
  const ctx = await getSellerContext();
  if (!ctx) return null;

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  if (!product || product.sellerId !== ctx.seller.id) notFound();

  const [categories, templates] = await Promise.all([getActiveCategories(), getActiveTemplates()]);

  const initial: ProductInitial = {
    id: product.id,
    title: product.title,
    subtitle: product.subtitle,
    description: product.description,
    features: product.features ?? [],
    categoryId: product.categoryId,
    priceCents: product.priceCents,
    discountPriceCents: product.discountPriceCents,
    saleEndsAt: product.saleEndsAt ? product.saleEndsAt.toISOString() : null,
    images: product.images ?? [],
    previewVideoUrl: product.previewVideoUrl,
    previewTemplateId: product.previewTemplateId,
    customizableDesigns: product.customizableDesigns ?? [],
    status: product.status,
    rejectionReason: product.rejectionReason,
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader eyebrow="تعديل المنتج" title={product.title} description="عدّل أي تفاصيل ثم احفظ. يمكنك أيضاً إرسال المنتج للمراجعة مرة أخرى بعد تعديل جوهري." />
      <ProductForm
        initial={initial}
        categories={categories.map((c) => ({ id: c.id, nameAr: c.nameAr, icon: c.icon }))}
        templates={templates.map((t) => ({ id: t.id, name: t.name, emoji: t.emoji }))}
      />
    </div>
  );
}
