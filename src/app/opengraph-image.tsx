import { ImageResponse } from "next/og";
import { BORDER, arabicLine, chip, stickerText } from "@/lib/og-ui";
import { OG, loadDataUrl, loadOgFonts } from "@/lib/og-assets";

export const alt = "فرحة ديجيتال: هدية شخصية بتتفتح وبتفرّح";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function SiteOpenGraph() {
  const [fonts, art] = await Promise.all([
    loadOgFonts(),
    loadDataUrl("images/og-art.png", "image/png"),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: OG.paper,
          color: OG.ink,
        }}
      >
        {/* Illustration card with hard shadow */}
        <div style={{ position: "absolute", left: 70, top: 74, width: 560, height: 500, display: "flex", borderRadius: 44, backgroundColor: OG.ink }} />
        <div
          style={{
            position: "absolute",
            left: 56,
            top: 60,
            width: 560,
            height: 500,
            display: "flex",
            borderRadius: 44,
            border: BORDER,
            backgroundColor: OG.lilac,
            overflow: "hidden",
          }}
        >
          <img src={art} alt="رسم توضيحي لهدية رقمية" width={552} height={492} />
        </div>

        {/* Copy column, anchored to the right for RTL reading */}
        <div
          style={{
            position: "absolute",
            right: 56,
            top: 60,
            width: 470,
            height: 500,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "flex-end",
          }}
        >
          {chip("هدية رقمية شخصية · مجانية", OG.white, { marginBottom: 36 })}
          {arabicLine("فرحة ديجيتال", { fontFamily: "Lalezar", fontSize: 72, lineHeight: 1.15 })}
          <div style={{ display: "flex", marginTop: 34 }}>{stickerText(["هدية بتتفتح", "وتفرّح بجد"], OG.flame, 54)}</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: 28 }}>
            {arabicLine("صمّم رسالتك", { fontFamily: "Readex Pro", fontWeight: 700, fontSize: 26, lineHeight: 1.6, color: OG.inkSoft })}
            {arabicLine("واختار تأثير الفتح", { fontFamily: "Readex Pro", fontWeight: 700, fontSize: 26, lineHeight: 1.6, color: OG.inkSoft })}
            {arabicLine("وابعتها برابط واحد مجاناً", { fontFamily: "Readex Pro", fontWeight: 700, fontSize: 26, lineHeight: 1.6, color: OG.inkSoft })}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
