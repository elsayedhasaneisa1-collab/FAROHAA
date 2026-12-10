import type { NextConfig } from "next";

const NOINDEX = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex" };

const nextConfig: NextConfig = {
  experimental: {
    // Product images, design files and payment receipts are uploaded via server actions.
    serverActions: { bodySizeLimit: "25mb" },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "files.catbox.moe",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      // Gift pages must never be indexed, and must never leak their private token via Referer.
      { source: "/g/:path*", headers: [NOINDEX, { key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/dashboard", headers: [NOINDEX] },
      { source: "/dashboard/:path*", headers: [NOINDEX] },
      { source: "/api/:path*", headers: [NOINDEX] },
      { source: "/auth/:path*", headers: [NOINDEX] },
      { source: "/seller/:path*", headers: [NOINDEX] },
      { source: "/orders/:path*", headers: [NOINDEX] },
      { source: "/owner/:path*", headers: [NOINDEX] },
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
