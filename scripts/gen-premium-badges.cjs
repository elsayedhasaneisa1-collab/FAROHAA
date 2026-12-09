/* Generates 520x520 OG sticker badges for the five premium FAROHAA templates. */
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { ImageResponse } = require("next/dist/compiled/@vercel/og/index.node.js");

const h = React.createElement;
const root = process.cwd();
const font = (file) => {
  const b = fs.readFileSync(path.join(root, "src/assets/fonts", file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const fonts = [
  { name: "Lalezar", data: font("Lalezar-Regular.ttf"), weight: 400, style: "normal" },
  { name: "Readex Pro", data: font("ReadexPro-Bold.ttf"), weight: 700, style: "normal" },
];

const BADGES = [
  { id: "royal", emoji: "👑", bg: "linear-gradient(155deg,#3A2C12 0%,#8A6A1F 55%,#F0D488 130%)" },
  { id: "soft", emoji: "🌸", bg: "linear-gradient(155deg,#FFE9F0 0%,#F4A6C0 55%,#D6336C 130%)" },
  { id: "editorial", emoji: "📰", bg: "linear-gradient(155deg,#FFFFFF 0%,#F2F1EC 55%,#151311 150%)" },
  { id: "cinematic", emoji: "🎬", bg: "linear-gradient(155deg,#0B1B33 0%,#274B8F 55%,#050A16 130%)" },
  { id: "minimal", emoji: "🤍", bg: "linear-gradient(155deg,#FAFAF7 0%,#EFEDE6 55%,#B79B5E 140%)" },
];

function badge(b) {
  return h(
    "div",
    { style: { position: "relative", width: 520, height: 520, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent" } },
    h("div", { style: { position: "absolute", left: 26, top: 28, width: 452, height: 452, borderRadius: 92, background: "#151311" } }),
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
          background: b.bg,
          fontSize: 246,
          lineHeight: 1,
        },
      },
      b.emoji,
    ),
  );
}

(async () => {
  for (const b of BADGES) {
    const res = new ImageResponse(badge(b), { width: 520, height: 520, fonts });
    const buf = Buffer.from(await res.arrayBuffer());
    const out = path.join(root, "src/assets/images", `badge-${b.id}.png`);
    fs.writeFileSync(out, buf);
    console.log("wrote", path.relative(root, out), `${Math.round(buf.length / 1024)}KB`);
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
