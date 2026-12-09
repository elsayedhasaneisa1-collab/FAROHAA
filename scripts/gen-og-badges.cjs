/* One-off generator for Open Graph template badges (emoji artwork rasterized without custom fonts,
   because passing Arabic TTF fonts to next/og triggers a gray fallback box behind emoji).
   Run: node scripts/gen-og-badges.cjs
   Output: src/assets/images/badge-<template>.png (520x520) */
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const h = React.createElement;
const { ImageResponse } = require("next/dist/compiled/@vercel/og/index.node.js");

const OUT_DIR = path.join(process.cwd(), "src", "assets", "images");

const BADGES = [
  { id: "birthday", emoji: "🎂", bg: "#FFE3EE" },
  { id: "love", emoji: "💌", bg: "#FFE7DA" },
  { id: "thanks", emoji: "🏅", bg: "#F1E7CE" },
  { id: "success", emoji: "🏆", bg: "#E4DBFF" },
  { id: "surprise", emoji: "🎁", bg: "#E7E0FF" },
];

function badge({ emoji, bg }) {
  return h(
    "div",
    { style: { position: "relative", width: 520, height: 520, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent" } },
    // hard offset shadow
    h("div", { style: { position: "absolute", left: 26, top: 28, width: 452, height: 452, borderRadius: 92, background: "#151311" } }),
    // sticker
    h(
      "div",
      {
        style: {
          position: "absolute",
          left: 12,
          top: 12,
          width: 452,
          height: 452,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 92,
          border: "6px solid #151311",
          background: bg,
          fontSize: 250,
          lineHeight: 1,
        },
      },
      emoji,
    ),
  );
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const item of BADGES) {
    const res = new ImageResponse(badge(item), { width: 520, height: 520 });
    const buffer = Buffer.from(await res.arrayBuffer());
    const file = path.join(OUT_DIR, `badge-${item.id}.png`);
    fs.writeFileSync(file, buffer);
    console.log("wrote", path.relative(process.cwd(), file), `${Math.round(buffer.length / 1024)}KB`);
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
