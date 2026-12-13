import { describe, expect, it } from "vitest";
import { LOCALES, isLocale, localePath, splitLocale } from "@/i18n/config";
import { around, fmt, getMessages } from "@/i18n/messages";
import { en } from "@/i18n/messages/en";
import { ms } from "@/i18n/messages/ms";
import { ta } from "@/i18n/messages/ta";
import { zh } from "@/i18n/messages/zh";

describe("language paths", () => {
  it("keeps English unprefixed and prefixes the others", () => {
    expect(localePath("en", "/menu")).toBe("/menu");
    expect(localePath("zh", "/menu")).toBe("/zh/menu");
    expect(localePath("ms", "/")).toBe("/ms");
    expect(localePath("ta", "/#outlets")).toBe("/ta#outlets");
    expect(localePath("zh", "/?cat=rice")).toBe("/zh?cat=rice");
  });
  it("leaves external links and anchors alone", () => {
    expect(localePath("zh", "https://app.grab.com/s/x")).toBe("https://app.grab.com/s/x");
    expect(localePath("zh", "#top")).toBe("#top");
    expect(localePath("zh", "//evil.example/x")).toBe("//evil.example/x");
  });
  it("splits a prefixed path back into language and page", () => {
    expect(splitLocale("/zh/menu")).toEqual({ locale: "zh", path: "/menu", prefixed: true });
    expect(splitLocale("/ta")).toEqual({ locale: "ta", path: "/", prefixed: true });
    expect(splitLocale("/menu")).toEqual({ locale: "en", path: "/menu", prefixed: false });
    // A page whose name merely starts with a language code is not a prefix.
    expect(splitLocale("/zhong")).toEqual({ locale: "en", path: "/zhong", prefixed: false });
    for (const l of LOCALES) expect(splitLocale(localePath(l, "/menu/chicken-chop")).path).toBe("/menu/chicken-chop");
  });
  it("accepts only the four languages", () => {
    expect(isLocale("ms")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

type Tree = { [k: string]: unknown };
function leaves(o: unknown, prefix = ""): [string, string][] {
  if (typeof o === "string") return [[prefix, o]];
  if (Array.isArray(o)) return o.flatMap((v, i) => leaves(v, `${prefix}[${i}]`));
  if (o && typeof o === "object") return Object.entries(o as Tree).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
  return [];
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe.each([["zh", zh], ["ms", ms], ["ta", ta]] as const)("%s dictionary", (locale, partial) => {
  const english = new Map(leaves(en));
  it("only uses keys that exist in English", () => {
    for (const [key] of leaves(partial)) expect(english.has(key), key).toBe(true);
  });
  it("keeps the same {placeholders} as English", () => {
    for (const [key, text] of leaves(partial)) {
      if (text === "") continue;
      expect(placeholders(text), key).toEqual(placeholders(english.get(key)!));
    }
  });
  it("gives a full dictionary with English filling every gap (never an empty or raw key)", () => {
    const full = getMessages(locale);
    const got = new Map(leaves(full));
    for (const [key, text] of english) {
      expect(got.has(key), key).toBe(true);
      if (text !== "") expect(got.get(key), key).not.toBe("");
    }
    // Promotion terms are deliberately left to the reviewed English text.
    expect(full.promos.standardTerms).toBe(en.promos.standardTerms);
  });
  it("translates the main interface", () => {
    const full = getMessages(locale);
    expect(full.nav.items.menu.label === en.nav.items.menu.label && locale !== "ms").toBe(false);
    expect(full.status.open).not.toBe(en.status.open);
    expect(full.hours.days).toHaveLength(7);
  });
});

describe("fmt and around", () => {
  it("fills placeholders and drops unknown ones rather than showing them", () => {
    expect(fmt("Daily {hours}", { hours: "10am – 10pm" })).toBe("Daily 10am – 10pm");
    expect(fmt("Hi {who}")).toBe("Hi ");
  });
  it("splits text around a link placeholder", () => {
    expect(around("See our {privacy}.", "privacy")).toEqual(["See our ", "."]);
    expect(around("No link", "privacy")).toEqual(["No link", ""]);
  });
});
