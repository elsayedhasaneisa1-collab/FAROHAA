import type { MetadataRoute } from "next";
import { getAppOrigin } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await getAppOrigin();
  const lastModified = new Date();
  return [
    { url: `${origin}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/marketplace`, lastModified, changeFrequency: "daily", priority: 0.95 },
    { url: `${origin}/sell`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/templates`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/signup`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/login`, lastModified, changeFrequency: "monthly", priority: 0.3 },
  ];
}
