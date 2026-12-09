/* Generates the 520x520 Open Graph sticker badge for Christmas Magic. */
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { ImageResponse } = require("next/dist/compiled/@vercel/og/index.node.js");

const h = React.createElement;
const root = process.cwd();
const font = (file) => {
  const buffer = fs.readFileSync(path.join(root, "src/assets/fonts", file));
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
};
const fonts = [
  { name: "Lalezar", data: font("Lalezar-Regular.ttf"), weight: 400, style: "normal" },
  { name: "Readex Pro", data: font("ReadexPro-Bold.ttf"), weight: 700, style: "normal" },
];

async function main() {
  const element = h(
    "div",
    {
      style: {
        position: "relative",
        width: 520,
        height: 520,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "transparent",
      },
    },
    h("div", {
      style: {
        position: "absolute",
        left: 26,
        top: 28,
        width: 452,
        height: 452,
        borderRadius: 92,
        background: "#151311",
      },
    }),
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
          background: "linear-gradient(155deg,#0B241C 0%,#173B2E 48%,#7F1D1D 130%)",
          fontSize: 246,
          lineHeight: 1,
        },
      },
      "🎄",
    ),
  );

  const response = new ImageResponse(element, { width: 520, height: 520, fonts });
  const buffer = Buffer.from(await response.arrayBuffer());
  const out = path.join(root, "src/assets/images/badge-christmas.png");
  fs.writeFileSync(out, buffer);
  console.log("wrote", out, `${Math.round(buffer.length / 1024)}KB`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
