import type { ContentKey } from "./content";

export type FieldKind = "text" | "textarea" | "lines" | "paragraphs" | "bool" | "nullableText";
export interface FieldDef { name: string; label: string; kind: FieldKind; max?: number; hint?: string }

/** Form layout for each content block (validated by CONTENT_SCHEMAS on save). */
export const CONTENT_FIELDS: Record<ContentKey, FieldDef[]> = {
  "home.hero": [
    { name: "eyebrow", label: "Small heading above", kind: "text", max: 80 },
    { name: "headline", label: "Headline", kind: "text", max: 120 },
    { name: "subheadline", label: "Supporting text", kind: "textarea", max: 400 },
    { name: "primaryCta", label: "Main button label", kind: "text", max: 40 },
    { name: "secondaryCta", label: "Second button label", kind: "text", max: 40 },
  ],
  brand: [
    { name: "motto", label: "Motto", kind: "text", max: 120 },
    { name: "supporting", label: "Supporting line", kind: "text", max: 120 },
  ],
  "about.story": [
    { name: "title", label: "Title", kind: "text", max: 140 },
    { name: "paragraphs", label: "Story paragraphs", kind: "paragraphs", hint: "Separate paragraphs with a blank line. Only include verified facts." },
    { name: "placeholders", label: "Facts still to confirm (internal prompts shown as “coming soon” notes)", kind: "lines", hint: "One per line" },
  ],
  announcement: [
    { name: "enabled", label: "Show the announcement bar", kind: "bool" },
    { name: "message", label: "Message", kind: "text", max: 200 },
    { name: "href", label: "Link (optional)", kind: "nullableText", max: 300, hint: "A site path like /promotions or an https:// link" },
  ],
  notices: [
    { name: "pricing", label: "Pricing notice", kind: "textarea", max: 1500 },
    { name: "allergen", label: "Allergen notice", kind: "textarea", max: 1500 },
    { name: "photography", label: "Photography notice", kind: "textarea", max: 1500 },
    { name: "halal", label: "Halal status notice", kind: "textarea", max: 1500, hint: "Don't claim certification unless verified with MUIS" },
  ],
};

export function formToContent(fields: FieldDef[], fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = String(fd.get(f.name) ?? "");
    if (f.kind === "bool") out[f.name] = fd.get(f.name) === "on";
    else if (f.kind === "lines") out[f.name] = raw.split("\n").map((s) => s.trim()).filter(Boolean);
    else if (f.kind === "paragraphs") out[f.name] = raw.split(/\n\s*\n/).map((s) => s.trim().replace(/\s*\n\s*/g, " ")).filter(Boolean);
    else if (f.kind === "nullableText") out[f.name] = raw.trim() || null;
    else out[f.name] = raw.trim();
  }
  return out;
}
