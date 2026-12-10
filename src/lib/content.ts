import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { TAGS } from "./settings";

const short = (max: number) => z.string().trim().max(max);

export const CONTENT_SCHEMAS = {
  "home.hero": z.object({
    eyebrow: short(80), headline: short(120).min(1), subheadline: short(400),
    primaryCta: short(40).min(1), secondaryCta: short(40).min(1),
  }),
  brand: z.object({ motto: short(120).min(1), supporting: short(120) }),
  "about.story": z.object({
    title: short(140).min(1),
    paragraphs: z.array(short(1500).min(1)).min(1).max(12),
    placeholders: z.array(short(200)).max(10).default([]),
  }),
  announcement: z.object({
    enabled: z.boolean(), message: short(200),
    href: z.string().trim().max(300).regex(/^(\/|https:\/\/)/, "Use a site path (/menu) or an https:// link").nullable(),
  }),
  notices: z.object({ pricing: short(1500), allergen: short(1500), photography: short(1500), halal: short(1500) }),
} as const;

export type ContentKey = keyof typeof CONTENT_SCHEMAS;
export type ContentOf<K extends ContentKey> = z.infer<(typeof CONTENT_SCHEMAS)[K]>;
export const CONTENT_KEYS = Object.keys(CONTENT_SCHEMAS) as ContentKey[];

export const CONTENT_LABELS: Record<ContentKey, string> = {
  "home.hero": "Homepage hero",
  brand: "Brand motto",
  "about.story": "Our story",
  announcement: "Announcement bar",
  notices: "Customer notices (pricing, allergens, photos)",
};

const loadPublished = unstable_cache(
  async (key: string): Promise<unknown | null> => {
    const [row] = await db()`
      select v.data from app.content_entries e
        join app.content_versions v on v.entry_key = e.key and v.version_no = e.published_version
       where e.key = ${key}`;
    return row ? row.data : null;
  },
  ["content-published"],
  { tags: [TAGS.content], revalidate: 300 },
);

/** Published content, validated. Returns null (never throws) when missing or invalid. */
export async function getContent<K extends ContentKey>(key: K): Promise<ContentOf<K> | null> {
  const data = await loadPublished(key);
  const parsed = CONTENT_SCHEMAS[key].safeParse(data);
  return parsed.success ? (parsed.data as ContentOf<K>) : null;
}
