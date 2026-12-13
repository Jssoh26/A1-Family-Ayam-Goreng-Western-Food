import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import type { Locale } from "@/i18n/config";
import { db } from "./db";
import { TAGS } from "./settings";

// Translations of admin-edited website text (see app.translations).
//
// The English always lives in its own table. A translation is used on the
// website only when it is PUBLISHED and was made from the English that is
// there now (same source hash). If the English is edited later, the website
// shows English again until someone updates the translation, so an outdated
// price, allergen or promotion text is never shown in another language.

export type TranslationValue = string | string[];
export type ResourceType = "content" | "menu_category" | "menu_item" | "timeline_entry" | "promotion";
export type TranslationLocale = Exclude<Locale, "en">;
export const TRANSLATION_LOCALES: TranslationLocale[] = ["zh", "ms", "ta"];

export interface FieldDef { field: string; label: string; kind: "line" | "text" | "paragraphs"; max: number }

/** Every translatable field. Dish names and addresses are deliberately not here: they stay as written. */
export const FIELDS: Record<ResourceType, FieldDef[]> & { contentByKey: Record<string, FieldDef[]> } = {
  contentByKey: {
    "home.hero": [
      { field: "eyebrow", label: "Small heading", kind: "line", max: 80 },
      { field: "headline", label: "Headline", kind: "line", max: 120 },
      { field: "subheadline", label: "Intro paragraph", kind: "text", max: 400 },
      { field: "primaryCta", label: "Main button", kind: "line", max: 40 },
      { field: "secondaryCta", label: "Second button", kind: "line", max: 40 },
    ],
    brand: [
      { field: "motto", label: "Motto", kind: "line", max: 120 },
      { field: "supporting", label: "Supporting line", kind: "line", max: 120 },
    ],
    "about.story": [
      { field: "title", label: "Title", kind: "line", max: 140 },
      { field: "paragraphs", label: "Paragraphs", kind: "paragraphs", max: 1500 },
    ],
    announcement: [{ field: "message", label: "Message", kind: "line", max: 200 }],
    notices: [
      { field: "allergen", label: "Allergens", kind: "text", max: 1500 },
      { field: "halal", label: "Halal status", kind: "text", max: 1500 },
      { field: "pricing", label: "Pricing", kind: "text", max: 1500 },
      { field: "photography", label: "Food photos", kind: "text", max: 1500 },
    ],
  },
  content: [],
  menu_category: [
    { field: "name", label: "Category name", kind: "line", max: 80 },
    { field: "description", label: "Description", kind: "text", max: 500 },
  ],
  menu_item: [
    { field: "description", label: "Description", kind: "text", max: 1000 },
    { field: "dietary_notes", label: "Dietary notes", kind: "text", max: 500 },
  ],
  timeline_entry: [
    { field: "date_label", label: "Date label", kind: "line", max: 60 },
    { field: "title", label: "Title", kind: "line", max: 160 },
    { field: "body", label: "Text", kind: "text", max: 2000 },
    { field: "image_caption", label: "Photo caption", kind: "line", max: 300 },
  ],
  promotion: [
    { field: "name", label: "Promotion name", kind: "line", max: 120 },
    { field: "public_description", label: "Description", kind: "text", max: 1000 },
    { field: "terms", label: "Terms", kind: "text", max: 3000 },
  ],
};

export const CONTENT_GROUP_LABELS: Record<string, string> = {
  "home.hero": "Homepage hero", brand: "Brand motto", "about.story": "Our story", announcement: "Announcement bar", notices: "Customer notices",
};
export const TYPE_LABELS: Record<ResourceType, string> = {
  content: "Website text", menu_category: "Menu category", menu_item: "Menu item", timeline_entry: "Journey entry", promotion: "Promotion",
};

export function fieldsFor(type: ResourceType, id: string): FieldDef[] {
  return type === "content" ? FIELDS.contentByKey[id] ?? [] : FIELDS[type];
}

/** Normalised English → short hash, so whitespace-only edits don't flag a translation as outdated. */
export function sourceHash(value: TranslationValue | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const norm = Array.isArray(value) ? value.map((v) => v.trim().replace(/\s+/g, " ")) : value.trim().replace(/\s+/g, " ");
  if (norm === "" || (Array.isArray(norm) && norm.every((v) => v === ""))) return null;
  return createHash("sha256").update(JSON.stringify(norm)).digest("hex").slice(0, 24);
}

type Published = Map<string, { value: TranslationValue; hash: string | null }>;
const keyOf = (type: ResourceType, id: string, field: string) => `${type}:${id}:${field}`;

const loadPublished = unstable_cache(
  async (locale: string): Promise<[string, { value: TranslationValue; hash: string | null }][]> => {
    const rows = await db()`
      select resource_type, resource_id, field, published_value, source_hash
        from app.translations where locale = ${locale} and published_value is not null`;
    return rows.map((r) => [keyOf(r.resource_type as ResourceType, r.resource_id as string, r.field as string),
      { value: r.published_value as TranslationValue, hash: (r.source_hash as string | null) ?? null }]);
  },
  ["translations-published"],
  { tags: [TAGS.translations], revalidate: 300 },
);

/** Looks up published, up-to-date translations for one language. English pages never query. */
export async function translator(locale: Locale) {
  const map: Published = locale === "en" ? new Map() : new Map(await loadPublished(locale));
  /** The translation of `english`, or `english` itself when there is no current published translation. */
  function tr<T extends TranslationValue | null>(type: ResourceType, id: string, field: string, english: T): T {
    if (english === null || english === undefined || map.size === 0) return english;
    const hit = map.get(keyOf(type, id, field));
    if (!hit || hit.hash !== sourceHash(english)) return english;
    if (Array.isArray(english) !== Array.isArray(hit.value)) return english;
    return hit.value as T;
  }
  /** Whether `field` is shown translated (to mark English fallbacks with lang="en"). */
  const has = (type: ResourceType, id: string, field: string, english: TranslationValue | null) =>
    english !== null && tr(type, id, field, english) !== english;
  return { tr, has, locale };
}
export type Translator = Awaited<ReturnType<typeof translator>>;
