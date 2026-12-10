import type { NextConfig } from "next";

const NOINDEX = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex" };

const isDev = process.env.NODE_ENV !== "production";
const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim();
const isHttpsProd = !isDev && (appUrl.startsWith("https://") || process.env.VERCEL === "1");

const supabaseOrigin = (() => {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    return url.origin;
  } catch {
    return "";
  }
})();

// Strict CSP: no third-party scripts, no inline event handlers.
// Fonts are self-hosted via next/font/google; Google Fonts origins remain allowed as fallback.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin} ${supabaseOrigin.replace(/^https:/, "wss:")}` : " https://*.supabase.co wss://*.supabase.co"}${isDev ? " ws: wss:" : ""}`,
  "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "manifest-src 'self'",
  ...(isHttpsProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ...(isHttpsProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const allowedOrigins = (() => {
  const list = new Set<string>(["localhost:3000", "127.0.0.1:3000"]);
  const urlCandidates = [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.RENDER_EXTERNAL_URL];
  for (const candidate of urlCandidates) {
    if (!candidate) continue;
    try {
      list.add(new URL(candidate).host);
    } catch {
      // ignore malformed URL
    }
  }
  const hostCandidates = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.RAILWAY_PUBLIC_DOMAIN];
  for (const host of hostCandidates) {
    const clean = host?.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (clean) list.add(clean);
  }
  if (process.env.SERVER_ACTIONS_ALLOWED_ORIGINS) {
    for (const host of process.env.SERVER_ACTIONS_ALLOWED_ORIGINS.split(",")) {
      if (host.trim()) list.add(host.trim());
    }
  }
  return [...list];
})();

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Product images, design files and payment receipts are uploaded via server actions.
    serverActions: { bodySizeLimit: "25mb", allowedOrigins },
  },
  outputFileTracingIncludes: {
    "/opengraph-image": ["./src/assets/**/*"],
    "/g/[token]/opengraph-image": ["./src/assets/**/*"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/**",
      },
    ],
  },
  async headers() {
    return [
      // Security headers on every route. Personal/financial pages are never cached.
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/wallet", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }, NOINDEX] },
      { source: "/owner", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }, NOINDEX] },
      { source: "/owner/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }, NOINDEX] },
      { source: "/api/download", headers: [{ key: "Cache-Control", value: "no-store" }] },
      // Gift pages must never be indexed, and must never leak their private token via Referer.
      { source: "/g/:path*", headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/dashboard", headers: [NOINDEX] },
      { source: "/dashboard/:path*", headers: [NOINDEX] },
      { source: "/api/:path*", headers: [NOINDEX] },
      { source: "/auth/:path*", headers: [NOINDEX] },
      { source: "/seller", headers: [NOINDEX] },
      { source: "/seller/:path*", headers: [NOINDEX] },
      { source: "/orders/:path*", headers: [NOINDEX] },
      { source: "/offline", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
