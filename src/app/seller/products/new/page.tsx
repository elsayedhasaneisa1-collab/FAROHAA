import { Flash, PageTitle } from "@/components/market/ui";
import { ProductForm } from "@/components/market/product-form";
import { getActiveCategories } from "@/lib/market-queries";

export const dynamic = "force-dynamic";
type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function NewProductPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const categories = await getActiveCategories();
  return (
    <div className="page-enter">
      <Flash ok={sp.ok} err={sp.err} />
      <PageTitle kicker="منتج جديد" title="أضف هدية رقمية" />
      <ProductForm categories={categories} />
    </div>
  );
}
