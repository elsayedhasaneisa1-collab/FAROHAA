import type { MetadataRoute } from "next";
import { getAppOrigin } from "@/lib/queries";

export const dynamic = "force-dynamic";

// Gift pages (/g/*) are intentionally NOT disallowed here: Google can only honour their
// "noindex" directive (meta tag + X-Robots-Tag header) if it is allowed to crawl them.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await getAppOrigin();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/", "/offline"] }],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
