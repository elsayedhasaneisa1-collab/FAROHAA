import type { CSSProperties } from "react";
import { OG } from "@/lib/og-assets";

// Satori (next/og) has no box-shadow, so the hard offset shadow is a second identical box behind.
export const BORDER = `4px solid ${OG.ink}`;

/**
 * One Arabic line rendered word by word. Satori mis-orders Arabic words inside a single text node
 * (even with direction/lang), so each word is its own flex item, placed in reverse so the
 * left-to-right visual order matches Arabic reading order. Words are shaped individually, so letters still connect.
 */
export function arabicLine(text: string, style: CSSProperties = {}) {
  const words = text.split(" ").filter(Boolean).reverse();
  return (
    <div style={{ display: "flex", ...style }}>
      {words.map((word, index) => (
        <div key={`${index}-${word}`} style={{ display: "flex", marginRight: index < words.length - 1 ? 10 : 0 }}>
          {word}
        </div>
      ))}
    </div>
  );
}

/**
 * Headline lines on a colored block with the brand's hard shadow. Plain function, not a component.
 * Lalezar only covers the glyph sequences used in the fixed brand copy; pass Readex Pro for
 * dynamic text (it renders every Arabic sequence reliably).
 */
export function stickerText(
  lines: string[],
  background: string,
  fontSize: number,
  font: { family: string; weight?: number } = { family: "Lalezar" },
) {
  // Never pass `fontWeight: undefined` explicitly — satori throws on it.
  const textStyle: CSSProperties = { fontFamily: font.family, fontSize, lineHeight: 1.25 };
  if (font.weight) textStyle.fontWeight = font.weight;
  const box: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    padding: "14px 30px 18px",
    borderRadius: 26,
    border: BORDER,
    ...textStyle,
  };
  const content = lines.map((line) => (
    <div key={line} style={{ display: "flex" }}>
      {arabicLine(line, textStyle)}
    </div>
  ));

  return (
    <div style={{ position: "relative", display: "flex" }}>
      <div style={{ position: "absolute", left: 10, top: 10, ...box, backgroundColor: OG.ink, color: OG.ink }}>{content}</div>
      <div style={{ position: "relative", ...box, backgroundColor: background, color: OG.ink }}>{content}</div>
    </div>
  );
}

/** Small pill label with the brand border. */
export function chip(label: string, background: string, extra: CSSProperties = {}) {
  return (
    <div
      style={{
        display: "flex",
        padding: "10px 22px",
        borderRadius: 999,
        border: "3px solid " + OG.ink,
        backgroundColor: background,
        color: OG.ink,
        fontFamily: "Readex Pro",
        fontSize: 22,
        fontWeight: 700,
        lineHeight: 1.5,
        ...extra,
      }}
    >
      {arabicLine(label, { fontFamily: "Readex Pro", fontWeight: 700, fontSize: 22, lineHeight: 1.5 })}
    </div>
  );
}
