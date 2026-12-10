import { getSellerContext } from "@/lib/marketplace/access";
import { StoreForm } from "@/components/marketplace/seller-controls";
import { PageHeader } from "@/components/marketplace/seller-ui";

export const dynamic = "force-dynamic";

export default async function SellerStoreSettingsPage() {
  const ctx = await getSellerContext();
  if (!ctx) return null;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader eyebrow="هوية المتجر" title="إعدادات المتجر المستقل" description="عدّل اسم المتجر وشعاره ووصفه وبيانات الاستلام. التغييرات تنعكس فوراً على صفحة متجرك العامة." />
      <StoreForm
        store={{
          name: ctx.store.name,
          tagline: ctx.store.tagline,
          description: ctx.store.description,
          logoUrl: ctx.store.logoUrl,
          coverUrl: ctx.store.coverUrl,
          slug: ctx.store.slug,
        }}
        seller={{
          phone: ctx.seller.phone,
          payoutMethod: ctx.seller.payoutMethod,
          payoutDetails: ctx.seller.payoutDetails,
          payoutAccountName: ctx.seller.payoutAccountName,
        }}
      />
    </div>
  );
}
