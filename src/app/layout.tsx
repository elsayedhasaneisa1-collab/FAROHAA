import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PwaRegister } from "@/components/pwa";
import { SoundProvider } from "@/components/sound-provider";
import { WavyBall } from "@/components/wavy-ball";
import { getAppOrigin } from "@/lib/queries";
import "./globals.css";

const TITLE = "فرحة ديجيتال | هدايا رقمية شخصية مجاناً";
const DESCRIPTION =
  "هدايا رقمية شخصية تفرّح اللي بتحبهم من غير ما تتكلّف. اكتب رسالة من قلبك، اختار تأثير الفتح، حدد الميعاد، واستقبل رد فعل المستلم. ابدأ مجاناً.";

export async function generateMetadata(): Promise<Metadata> {
  const origin = await getAppOrigin();
  return {
    metadataBase: new URL(origin),
    title: { default: TITLE, template: "%s | فرحة ديجيتال" },
    description: DESCRIPTION,
    applicationName: "فرحة ديجيتال",
    keywords: ["هدايا رقمية", "هدية إلكترونية", "كارت معايدة", "هدية عيد ميلاد", "رسالة تهنئة", "فرحة ديجيتال"],
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "فرحة ديجيتال", statusBarStyle: "default" },
    formatDetection: { telephone: false },
    robots: { index: true, follow: true },
    verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
    openGraph: {
      type: "website",
      locale: "ar_EG",
      siteName: "فرحة ديجيتال",
      title: TITLE,
      description: DESCRIPTION,
      url: "/",
    },
    // Images come from src/app/opengraph-image.tsx (generated, 1200x630) and are shared with Twitter.
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  };
}

export const viewport: Viewport = {
  themeColor: "#f6f1e7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="overflow-x-clip">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* This root layout intentionally applies the brand fonts across every App Router page. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500..800&family=Lalezar&family=Readex+Pro:wght@300..700&display=swap" />
        <noscript>
          <style>{".reveal{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body className="min-h-screen w-full overflow-x-clip antialiased">
        <SoundProvider />
        <PwaRegister />
        <WavyBall />
        {children}
      </body>
    </html>
  );
}
