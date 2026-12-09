import { ImageResponse } from "next/og";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { gifts } from "@/db/schema";
import { isGiftLocked } from "@/lib/gift-rows";
import { OG, loadDataUrl, loadOgFonts, type OgFont } from "@/lib/og-assets";
import { arabicLine, chip, stickerText } from "@/lib/og-ui";
import { getTemplateById } from "@/lib/template-catalog";

// Only public-safe fields are drawn here. The private message is never part of the image.
export const dynamic = "force-dynamic";
export const alt = "هدية مخصوصة من فرحة ديجيتال";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });

const OG_BACKGROUND: Record<string, string> = {
  birthday: "#FFD1E3",
  letter: "#F1E6FF",
  memories: "#DDF6E7",
  challenge: "#E7FFB0",
  surprise: "#D9CFFB",
};

const HIGHLIGHT: Record<string, string> = {
  birthday: "مفاجأة عيد ميلاد!",
  letter: "رسالة إليك",
  memories: "ذكرياتنا الحلوة",
  challenge: "تحدي أعز صديق!",
  surprise: "افتح هديتك!",
};

async function findGift(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null;
  const [gift] = await db.select().from(gifts).where(eq(gifts.token, token)).limit(1);
  return gift ?? null;
}

function fallbackImage(fonts: OgFont[]) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: OG.lilac, color: OG.ink }}>
        {arabicLine("فرحة ديجيتال", { fontFamily: "Lalezar", fontSize: 128, lineHeight: 1.1 })}
        <div style={{ display: "flex", marginTop: 28 }}>{arabicLine("الهدية دي مش موجودة", { fontFamily: "Readex Pro", fontWeight: 700, fontSize: 40 })}</div>
      </div>
    ),
    { ...size, fonts },
  );
}

export default async function GiftOpenGraph({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [fonts, gift] = await Promise.all([loadOgFonts(), findGift(token)]);
  if (!gift) return fallbackImage(fonts);

  const template = await getTemplateById(gift.template);
  const locked = isGiftLocked(gift);
  const when = gift.unlockAt ? dateFormat.format(gift.unlockAt).replace(/[‎‏]/g, "") : "";
  const background = OG_BACKGROUND[template.id] ?? OG.lilac;
  const highlight = locked ? "هديتك لسه بتتغلّف!" : HIGHLIGHT[template.id] ?? "في هدية مستنياك!";
  const highlightBg = locked ? OG.lime : template.primary;
  // Pre-rasterized template sticker (emoji artwork) avoids a gray fallback box that next/og draws
  // when color emoji are shaped together with the custom Arabic TTF fonts.
  const badge = await loadDataUrl(`images/badge-${template.id}.png`, "image/png").catch(() =>
    loadDataUrl("images/badge-surprise.png", "image/png"),
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: background,
          color: OG.ink,
          fontFamily: "Readex Pro",
        }}
      >
        {/* Decorative shapes */}
        <div style={{ position: "absolute", left: 30, top: 30, width: 92, height: 92, display: "flex", borderRadius: 46, border: `4px solid ${OG.ink}`, backgroundColor: OG.lime }} />
        <div style={{ position: "absolute", left: 26, bottom: 26, width: 104, height: 104, display: "flex", borderRadius: 52, border: `4px solid ${OG.ink}`, backgroundColor: OG.peach }} />

        {/* Template sticker artwork */}
        <img src={badge} width={380} height={380} style={{ position: "absolute", left: 92, top: 112 }} alt="" />

        {/* Copy column */}
        <div
          style={{
            position: "absolute",
            right: 64,
            top: 56,
            width: 560,
            height: 518,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            alignItems: "flex-end",
          }}
        >
          {chip(`من ${gift.senderName}`, OG.white)}

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            {arabicLine(`يا ${gift.recipientName}،`, { fontFamily: "Readex Pro", fontWeight: 700, fontSize: gift.recipientName.length > 9 ? 68 : 82, lineHeight: 1.18 })}
            {/* Dynamic text uses Readex Pro: Lalezar fails to shape some Arabic words (e.g. "ذكريات"). */}
            <div style={{ display: "flex", marginTop: 26 }}>{stickerText([highlight], highlightBg, 46, { family: "Readex Pro", weight: 700 })}</div>
            <div style={{ display: "flex", marginTop: 26 }}>
              {arabicLine(`بمناسبة ${gift.occasion}`, { fontFamily: "Readex Pro", fontWeight: 700, fontSize: 30, lineHeight: 1.4, color: OG.inkSoft })}
            </div>
            {locked && when ? <div style={{ display: "flex", marginTop: 16 }}>{chip(`تتفتح ${when}`, OG.white)}</div> : null}
          </div>

          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", width: 56, height: 56, borderRadius: 16, border: `4px solid ${OG.ink}`, backgroundColor: OG.flame, marginRight: 16 }} />
            {arabicLine("فرحة ديجيتال", { fontFamily: "Lalezar", fontSize: 46, lineHeight: 1.2 })}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
