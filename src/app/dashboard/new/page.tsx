import { redirect } from "next/navigation";
import { GiftBuilder } from "@/components/gift-builder";
import { getCurrentUser } from "@/lib/auth";
import { getAppOrigin } from "@/lib/queries";
import { listActiveTemplates } from "@/lib/template-catalog";

export default async function NewGiftPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/dashboard/new");
  const [origin, templates] = await Promise.all([getAppOrigin(), listActiveTemplates()]);
  return <GiftBuilder sender={user.name} origin={origin} templates={templates} />;
}
