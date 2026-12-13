import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";

export const TAGS = {
  settings: "settings",
  menu: "menu",
  outlets: "outlets",
  content: "content",
  reviews: "reviews",
  promotions: "promotions",
  timeline: "timeline",
  translations: "translations",
} as const;

export async function getSetting<T = unknown>(key: string): Promise<T | null> {
  const [row] = await db()`select value from app.site_settings where key = ${key}`;
  return row ? (row.value as T) : null;
}

export interface PublicBusinessInfo {
  name: string;
  uen: string | null;
  registrationDate: string | null;
  email: string | null;
  phone: string | null;
  instagram: string | null;
  facebook: string | null;
  /** GrabFood listing link and the outlet it is for; null hides the GrabFood button. */
  grabfoodUrl: string | null;
  grabfoodListing: string | null;
  hoursDisclaimer: string | null;
}

/** Only `is_public` settings ever reach the public site. Cached; invalidated on change. */
export const getPublicBusinessInfo = unstable_cache(
  async (): Promise<PublicBusinessInfo> => {
    const rows = await db()`select key, value from app.site_settings where is_public`;
    const m = new Map(rows.map((r) => [r.key as string, r.value]));
    const str = (k: string) => (typeof m.get(k) === "string" && (m.get(k) as string).trim() ? (m.get(k) as string) : null);
    return {
      name: str("business.name") ?? "A1 Family Ayam Goreng & Western Food",
      uen: str("business.uen"),
      registrationDate: str("business.registration_date"),
      email: str("contact.email"),
      phone: str("contact.phone"),
      instagram: str("social.instagram"),
      facebook: str("social.facebook"),
      grabfoodUrl: str("ordering.grabfood_url"),
      grabfoodListing: str("ordering.grabfood_listing"),
      hoursDisclaimer: str("outlets.hours_disclaimer"),
    };
  },
  ["public-business-info"],
  { tags: [TAGS.settings], revalidate: 300 },
);

/** Whole years since registration, computed at request time (never hard-coded). */
export function yearsSince(isoDate: string | null, now = new Date()): number | null {
  if (!isoDate) return null;
  const d = new Date(`${isoDate}T00:00:00+08:00`);
  if (Number.isNaN(d.getTime())) return null;
  let years = now.getUTCFullYear() - d.getUTCFullYear();
  const anniversary = new Date(d);
  anniversary.setUTCFullYear(d.getUTCFullYear() + years);
  if (anniversary > now) years--;
  return years;
}
