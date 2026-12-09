/* Generates OG sticker badges for the three newer templates (520x520).
   Run: node scripts/gen-new-badges.cjs */
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { ImageResponse } = require("next/dist/compiled/@vercel/og/index.node.js");

const h = React.createElement;
const OUT = path.join(process.cwd(), "src", "assets", "images");
const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");
const font = (file) => {
  const b = fs.readFileSync(path.join(FONT_DIR, file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const fonts = [
  { name: "Lalezar", data: font("Lalezar-Regular.ttf"), weight: 400, style: "normal" },
  { name: "Readex Pro", data: font("ReadexPro-Bold.ttf"), weight: 700, style: "normal" },
];

const BADGES = [
  { id: "letter", emoji: "💌", bg: "linear-gradient(150deg,#F1E6FF,#FFE3EE 60%,#FFF3D4)" },
  { id: "memories", emoji: "📸", bg: "linear-gradient(150deg,#DCEFFF,#DDF6E7 60%,#F6F1E7)" },
  { id: "challenge", emoji: "🧩", bg: "linear-gradient(150deg,#E7FFB0,#D9C6FF 55%,#FFD1BD)" },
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
          fontSize: 250,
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
    fs.writeFileSync(path.join(OUT, `badge-${b.id}.png`), buf);
    console.log("wrote", `badge-${b.id}.png`, `${Math.round(buf.length / 1024)}KB`);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
