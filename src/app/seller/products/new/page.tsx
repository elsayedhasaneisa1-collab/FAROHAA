import { getSellerContext } from "@/lib/marketplace/access";
import { getActiveCategories } from "@/lib/marketplace/queries";
import { getActiveTemplates } from "@/lib/queries";
import { ProductForm } from "@/components/marketplace/seller-controls";
import { PageHeader } from "@/components/marketplace/seller-ui";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;
  const [categories, templates] = await Promise.all([getActiveCategories(), getActiveTemplates()]);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader eyebrow="منتج جديد" title="أنشئ هدية رقمية للبيع" description="أضف كل تفاصيل المنتج كما تريد أن يراه العميل. يمكنك حفظه كمسودة أو إرساله للمراجعة مباشرة." />
      <ProductForm
        categories={categories.map((c) => ({ id: c.id, nameAr: c.nameAr, icon: c.icon }))}
        templates={templates.map((t) => ({ id: t.id, name: t.name, emoji: t.emoji }))}
      />
    </div>
  );
}
