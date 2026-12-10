import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { GiftBuilder, type EditableGift } from "@/components/gift-builder";
import { getCurrentUser } from "@/lib/auth";
import { getActiveTemplates, getAppOrigin } from "@/lib/queries";
import { isTemplateId } from "@/lib/templates";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewGiftPage({ searchParams }: { searchParams: Promise<{ edit?: string; template?: string }> }) {
  const [{ edit, template }, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (!user) {
    const destination = isTemplateId(template) ? `/dashboard/new?template=${encodeURIComponent(template)}` : "/dashboard/new";
    redirect(`/signup?next=${encodeURIComponent(destination)}`);
  }

  const [origin, templates] = await Promise.all([getAppOrigin(), getActiveTemplates()]);

  let initialGift: EditableGift | undefined;
  if (edit) {
    if (!UUID_RE.test(edit)) notFound();
    const [owned] = await db
      .select()
      .from(gifts)
      .where(and(eq(gifts.id, edit), eq(gifts.userId, user.id)))
      .limit(1);
    if (!owned) notFound();
    initialGift = {
      id: owned.id,
      token: owned.token,
      template: owned.template,
      config: owned.config ?? {},
      recipientName: owned.recipientName,
      senderName: owned.senderName,
      occasion: owned.occasion,
      message: owned.message,
      surpriseUrl: owned.surpriseUrl,
      effect: owned.effect,
      unlockAt: owned.unlockAt?.toISOString() ?? "",
    };
  }

  return (
    <GiftBuilder
      sender={user.name}
      origin={origin}
      templates={templates}
      initialGift={initialGift}
      initialTemplate={isTemplateId(template) ? template : undefined}
    />
  );
}
