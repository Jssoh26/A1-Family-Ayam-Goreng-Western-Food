import type { MetadataRoute } from "next";
import { LOCALES, localePath } from "@/i18n/config";
import { getPublicMenu } from "@/lib/public-data";
import { languageAlternates, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

const PAGES = ["/", "/menu", "/our-story", "/outlets", "/promotions", "/reviews", "/contact", "/notices", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const now = new Date();
  const abs = (alts: Record<string, string>) => Object.fromEntries(Object.entries(alts).map(([k, v]) => [k, `${base}${v === "/" ? "" : v}`]));
  // One entry per page per language, each listing all its language versions.
  const entry = (path: string, priority: number): MetadataRoute.Sitemap =>
    LOCALES.map((l) => {
      const p = localePath(l, path);
      return { url: `${base}${p === "/" ? "" : p}`, lastModified: now, changeFrequency: "weekly" as const, priority, alternates: { languages: abs(languageAlternates(path)) } };
    });
  const pages = PAGES.flatMap((p) => entry(p, p === "/" ? 1 : p === "/menu" ? 0.9 : 0.6));
  let items: MetadataRoute.Sitemap = [];
  try {
    const menu = await getPublicMenu();
    items = menu.items.flatMap((i) => entry(`/menu/${i.slug}`, 0.7));
  } catch {
    /* database unavailable: still serve the static pages */
  }
  return [...pages, ...items];
}
