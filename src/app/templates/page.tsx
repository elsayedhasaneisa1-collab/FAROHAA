import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { TemplateShowcase } from "@/components/template-showcase";
import { getActiveTemplates } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "معرض القوالب والمعاينة التفاعلية",
  description: "عاين قوالب الهدايا الرقمية التفاعلية في فرحة ديجيتال قبل التسجيل، واختر قالبك لبدء الإنشاء مباشرة.",
  alternates: { canonical: "/templates" },
};

export default async function TemplatesPage() {
  const templates = await getActiveTemplates();
  return (
    <>
      <SiteHeader />
      <TemplateShowcase templates={templates} />
      <footer className="border-t-2 border-ink bg-white px-4 py-8 text-center text-sm font-semibold text-muted">
        هدية شخصية تبدأ من كلمة حلوة — <Link href="/" className="font-bold text-ink underline decoration-flame decoration-2 underline-offset-4">ارجع للرئيسية</Link>
      </footer>
    </>
  );
}
