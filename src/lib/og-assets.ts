import { readFile } from "node:fs/promises";
import path from "node:path";

// Brand palette shared by every generated social image (matches globals.css).
export const OG = {
  ink: "#151311",
  inkSoft: "#4A4640",
  paper: "#F6F1E7",
  flame: "#FF5A36",
  lime: "#D9FF4F",
  lilac: "#C9B8FF",
  peach: "#FFD1BD",
  white: "#FFFFFF",
} as const;

export type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };

const cache = new Map<string, Promise<Buffer>>();

// Assets live under src/assets; the fixed subfolder keeps the filesystem access statically scoped for the bundler.
function readAsset(file: string): Promise<Buffer> {
  let pending = cache.get(file);
  if (!pending) {
    pending = readFile(path.join(process.cwd(), "src/assets", file));
    cache.set(file, pending);
  }
  return pending;
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy.buffer;
}

/** Arabic-capable fonts for next/og (the default font has no Arabic glyphs). */
export async function loadOgFonts(): Promise<OgFont[]> {
  const [display, body] = await Promise.all([
    readAsset("fonts/Lalezar-Regular.ttf"),
    readAsset("fonts/ReadexPro-Bold.ttf"),
  ]);
  return [
    { name: "Lalezar", data: toArrayBuffer(display), weight: 400, style: "normal" },
    { name: "Readex Pro", data: toArrayBuffer(body), weight: 700, style: "normal" },
  ];
}

export async function loadDataUrl(file: string, mime: string): Promise<string> {
  const buffer = await readAsset(file);
  return `data:${mime};base64,${buffer.toString("base64")}`;
}
