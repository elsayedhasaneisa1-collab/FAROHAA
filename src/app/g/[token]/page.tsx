import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { GiftUnwrapper } from "@/components/gift-unwrapper";
import { isGiftLocked } from "@/lib/gift-rows";
import { getTemplateById } from "@/lib/template-catalog";

export const dynamic = "force-dynamic";

const SITE_NAME = "فرحة ديجيتال";
const NEVER_INDEX = {
  index: false,
  follow: false,
  nocache: true,
  noarchive: true,
  nosnippet: true,
  noimageindex: true,
  googleBot: { index: false, follow: false, noimageindex: true, "max-snippet": 0, "max-image-preview": "none" as const },
};
const unlockFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });

async function findGift(token: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  const [gift] = await db.select().from(gifts).where(eq(gifts.token, token)).limit(1);
  return gift ?? null;
}

export async function generateViewport({ params }: { params: Promise<{ token: string }> }): Promise<Viewport> {
  const { token } = await params;
  const gift = await findGift(token);
  return { themeColor: gift ? (await getTemplateById(gift.template)).primary : "#F6F1E7" };
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const gift = await findGift(token);
  if (!gift) {
    return { title: "الهدية مش موجودة", robots: NEVER_INDEX };
  }

  // Titles and descriptions are safe to share publicly: the private message is never included.
  const locked = isGiftLocked(gift);
  const when = gift.unlockAt ? unlockFormat.format(gift.unlockAt) : "";
  const template = await getTemplateById(gift.template);
  const title = locked
    ? `هديتك لسه بتتغلّف يا ${gift.recipientName} ⏳`
    : `${template.emoji} ${template.name} لـ ${gift.recipientName} من ${gift.senderName}`;
  const description = locked
    ? `من ${gift.senderName}، هتتفتح ${when}. استنّى العدّاد يخلص وافتحها على ${SITE_NAME}.`
    : `من ${gift.senderName} · ${gift.occasion}. افتحها دلوقتي على ${SITE_NAME}.`;

  return {
    title,
    description,
    robots: NEVER_INDEX,
    manifest: `/g/${token}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: `هدية ${gift.recipientName}`, statusBarStyle: "default" },
    openGraph: {
      type: "website",
      locale: "ar_EG",
      siteName: SITE_NAME,
      title,
      description,
      url: `/g/${token}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function GiftPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const gift = await findGift(token);
  if (!gift) notFound();
  const template = await getTemplateById(gift.template);

  // Only non-secret fields are sent before opening; the message arrives via openGiftAction.
  return (
    <GiftUnwrapper
      template={template}
      gift={{
        token: gift.token,
        template: gift.template,
        config: gift.config,
        recipientName: gift.recipientName,
        senderName: gift.senderName,
        occasion: gift.occasion,
        effect: gift.effect,
        unlockAt: gift.unlockAt?.toISOString() ?? null,
        lockedInitially: isGiftLocked(gift),
      }}
    />
  );
}
