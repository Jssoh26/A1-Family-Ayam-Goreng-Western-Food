import type { Locale } from "./config";
import { en, type Messages } from "./messages/en";
import { ms } from "./messages/ms";
import { ta } from "./messages/ta";
import { zh } from "./messages/zh";

export type { Messages };

/** The parts of the dictionary interactive (client) components need; keeps page payloads small. */
export type ClientMessages = Pick<Messages, "common" | "lang" | "nav" | "consent" | "menu" | "food" | "promos" | "contact" | "status" | "hours">;
export const pickClient = (t: Messages): ClientMessages =>
  ({ common: t.common, lang: t.lang, nav: t.nav, consent: t.consent, menu: t.menu, food: t.food, promos: t.promos, contact: t.contact, status: t.status, hours: t.hours });
/** A translation may leave any key out: English is used for it. */
export type DeepPartial<T> = { [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };

const PARTIAL: Record<Exclude<Locale, "en">, DeepPartial<Messages>> = { zh, ms, ta };

function merge<T>(base: T, over: unknown): T {
  if (over === undefined || over === null) return base;
  if (typeof base !== "object" || base === null || Array.isArray(base)) {
    // Arrays and strings are replaced whole; an empty string means "not translated".
    if (typeof over === "string" && over.trim() === "" && typeof base === "string" && base !== "") return base;
    if (Array.isArray(base) && (!Array.isArray(over) || over.length !== base.length)) return base;
    return over as T;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const k of Object.keys(over as object)) {
    if (k in out) out[k] = merge(out[k], (over as Record<string, unknown>)[k]);
    else out[k] = (over as Record<string, unknown>)[k];
  }
  return out as T;
}

const cache = new Map<Locale, Messages>();
/** Full text for `locale`, with English filling any gap (so a missing key never shows as a raw key). */
export function getMessages(locale: Locale): Messages {
  if (locale === "en") return en;
  let m = cache.get(locale);
  if (!m) { m = merge(en, PARTIAL[locale]); cache.set(locale, m); }
  return m;
}

/** Fills {placeholders}. Unknown placeholders are left out rather than shown raw. */
export function fmt(text: string, vars: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : ""));
}

/** Splits "text {link} more" around one placeholder so a React element can go in the middle. */
export function around(text: string, key: string): [string, string] {
  const i = text.indexOf(`{${key}}`);
  return i < 0 ? [text, ""] : [text.slice(0, i), text.slice(i + key.length + 2)];
}
