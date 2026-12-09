import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "فرحة ديجيتال",
    short_name: "فرحة",
    description: "هدايا رقمية شخصية تفرّح اللي بتحبهم. صمّم رسالة، اختار تأثير الفتح، وأرسل مفاجأة برابط واحد.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    background_color: "#f6f1e7",
    theme_color: "#f6f1e7",
    categories: ["lifestyle", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "اعمل هدية", short_name: "هدية جديدة", url: "/dashboard/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "هداياي", short_name: "هداياي", url: "/dashboard/gifts", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
