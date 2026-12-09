import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { getTemplate } from "@/lib/templates";

export const dynamic = "force-dynamic";

// Each gift gets its own installable identity: an icon on the recipient's home screen that opens the gift.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return new NextResponse("Not found", { status: 404 });

  const [gift] = await db
    .select({ recipientName: gifts.recipientName, senderName: gifts.senderName, template: gifts.template })
    .from(gifts)
    .where(eq(gifts.token, token))
    .limit(1);
  if (!gift) return new NextResponse("Not found", { status: 404 });

  const theme = getTemplate(gift.template);
  const base = `/g/${token}`;
  const manifest = {
    id: base,
    name: `هدية لـ ${gift.recipientName} من ${gift.senderName}`,
    short_name: `هدية ${gift.recipientName}`.slice(0, 30),
    description: `مفاجأة مخصوصة من ${gift.senderName} على فرحة ديجيتال.`,
    start_url: `${base}?source=pwa`,
    scope: base,
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    background_color: theme.pageBg.includes("#") ? "#F6F1E7" : "#F6F1E7",
    theme_color: theme.primary,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
