import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Lalezar, Readex_Pro } from "next/font/google";
import type { ReactNode } from "react";
import { PwaRegister } from "@/components/pwa";
import { SoundProvider } from "@/components/sound-provider";
import { WavyBall } from "@/components/wavy-ball";
import { getAppOrigin } from "@/lib/queries";
import "./globals.css";

const lalezar = Lalezar({
  weight: "400",
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-lalezar",
});

const readexPro = Readex_Pro({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["arabic", "latin"],
  display: "swap",
  variable: "--font-readex",
});

const bricolage = Bricolage_Grotesque({
  weight: ["500", "600", "700", "800"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-bricolage",
});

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
    <html
      lang="ar"
      dir="rtl"
      className={`overflow-x-clip ${lalezar.variable} ${readexPro.variable} ${bricolage.variable}`}
    >
      <head>
        <noscript>
          <style>{".reveal{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body className="min-h-screen w-full overflow-x-clip font-sans antialiased">
        <SoundProvider />
        <PwaRegister />
        <WavyBall />
        {children}
      </body>
    </html>
  );
}
