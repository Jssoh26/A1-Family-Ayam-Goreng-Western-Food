import type { MetadataRoute } from "next";
import { getPublicMenu } from "@/lib/public-data";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const now = new Date();
  const pages = ["", "/menu", "/our-story", "/outlets", "/promotions", "/reviews", "/contact", "/notices", "/privacy", "/terms"].map((p) => ({
    url: `${base}${p}`, lastModified: now, changeFrequency: "weekly" as const, priority: p === "" ? 1 : p === "/menu" ? 0.9 : 0.6,
  }));
  let items: MetadataRoute.Sitemap = [];
  try {
    const menu = await getPublicMenu();
    items = menu.items.map((i) => ({ url: `${base}/menu/${i.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.7 }));
  } catch {
    /* database unavailable: still serve the static pages */
  }
  return [...pages, ...items];
}
