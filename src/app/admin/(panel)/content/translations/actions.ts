"use server";
import { z } from "zod";
import { suggestTranslations, TranslationRefused } from "@/lib/ai/translate";
import { aiConfigured, ExtractionUnavailable } from "@/lib/ai/extract";
import { auditTx, audit } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { logError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { getSetting } from "@/lib/settings";
import { invalidate } from "@/lib/revalidate";
import { bool, safeAction, str, UserError } from "@/lib/safe-action";
import { fieldsFor, sourceHash, TRANSLATION_LOCALES, type FieldDef, type ResourceType, type TranslationValue } from "@/lib/translations";
import { isEmpty, loadEnglish, loadFieldStates } from "@/lib/translations-admin";

const TYPES = ["content", "menu_category", "menu_item", "timeline_entry", "promotion"] as const;
const Target = z.object({
  type: z.enum(TYPES),
  id: z.string().min(1).max(80),
  locale: z.enum(TRANSLATION_LOCALES as ["zh", "ms", "ta"]),
});

function target(fd: FormData) {
  const t = Target.safeParse({ type: str(fd, "type"), id: str(fd, "id"), locale: str(fd, "locale") });
  if (!t.success) throw new UserError("Unknown item or language.");
  return t.data;
}

/** Paragraph fields are typed as one text box with a blank line between paragraphs. */
function parseValue(def: FieldDef, raw: string): TranslationValue | null {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (def.kind === "paragraphs") {
    const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    if (paras.length > 12) throw new UserError(`${def.label}: at most 12 paragraphs.`);
    if (paras.some((p) => p.length > def.max)) throw new UserError(`${def.label}: each paragraph can be at most ${def.max} characters.`);
    return paras.length ? paras : null;
  }
  const v = def.kind === "line" ? text.replace(/\s*\n\s*/g, " ") : text;
  if (v.length > def.max) throw new UserError(`${def.label}: at most ${def.max} characters.`);
  return v || null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Saves the language's text for one item, as a draft or published.
 * Publishing records the English it was translated from, so the website stops
 * showing it if the English is edited later.
 */
export const saveTranslationAction = safeAction("translations.save", async (fd) => {
  const s = await requireAction("content.manage");
  const { type, id, locale } = target(fd);
  const intent = str(fd, "intent") === "publish" ? "publish" : "draft";
  const english = await loadEnglish(type, id);
  if (!english) throw new UserError("This item no longer exists or has no published English text.");
  const states = new Map((await loadFieldStates(type, id, locale))!.map((f) => [f.def.field, f]));
  const checked = bool(fd, "checked_by_speaker");

  const changes: { field: string; value: TranslationValue | null; aiUnedited: boolean }[] = [];
  for (const def of fieldsFor(type, id)) {
    if (!fd.has(`f.${def.field}`)) continue;
    const value = parseValue(def, str(fd, `f.${def.field}`));
    const st = states.get(def.field)!;
    if (value && isEmpty(english[def.field])) throw new UserError(`${def.label}: there is no English text to translate yet. Add the English first.`);
    changes.push({ field: def.field, value, aiUnedited: st.draftIsAi && value !== null && same(value, st.draft) });
  }
  if (!changes.length) throw new UserError("Nothing to save.");
  if (intent === "publish" && changes.some((c) => c.aiUnedited) && !checked) {
    throw new UserError("Some text is an unedited AI suggestion. Have a fluent speaker check it, then tick “Checked by a fluent speaker” to publish.");
  }

  await db().begin(async (tx) => {
    for (const c of changes) {
      if (intent === "draft") {
        await tx`
          insert into app.translations (resource_type, resource_id, field, locale, draft_value, draft_is_ai, draft_updated_by, draft_updated_at)
          values (${type}, ${id}, ${c.field}, ${locale}, ${c.value === null ? null : tx.json(c.value as never)}, ${c.aiUnedited}, ${s.user.id}, now())
          on conflict (resource_type, resource_id, field, locale) do update
            set draft_value = excluded.draft_value, draft_is_ai = excluded.draft_is_ai,
                draft_updated_by = excluded.draft_updated_by, draft_updated_at = excluded.draft_updated_at`;
      } else {
        // Publish (an empty box unpublishes that field). The draft is cleared: it is now the published text.
        await tx`
          insert into app.translations (resource_type, resource_id, field, locale, published_value, source_hash, published_by, published_at)
          values (${type}, ${id}, ${c.field}, ${locale}, ${c.value === null ? null : tx.json(c.value as never)},
                  ${c.value === null ? null : sourceHash(english[c.field])}, ${s.user.id}, now())
          on conflict (resource_type, resource_id, field, locale) do update
            set published_value = excluded.published_value, source_hash = excluded.source_hash,
                published_by = excluded.published_by, published_at = excluded.published_at,
                draft_value = null, draft_is_ai = false, draft_updated_by = null, draft_updated_at = null`;
      }
    }
    await auditTx(tx, {
      actorUserId: s.user.id, actorLabel: s.user.email, action: intent === "publish" ? "translations.publish" : "translations.save_draft",
      resourceType: `translation:${type}`, resourceId: id,
      metadata: { locale, fields: changes.map((c) => c.field), aiChecked: intent === "publish" && changes.some((c) => c.aiUnedited) ? true : undefined },
    });
  });
  if (intent === "publish") invalidate("translations");
  return ok(intent === "publish" ? "Published. The website shows it now." : "Draft saved. It isn’t on the website until you publish it.");
});

/** Takes one language of an item off the website. Published text is kept as a draft so nothing is lost. */
export const unpublishTranslationAction = safeAction("translations.unpublish", async (fd) => {
  const s = await requireAction("content.manage");
  const { type, id, locale } = target(fd);
  await db().begin(async (tx) => {
    const rows = await tx`
      update app.translations
         set draft_value = coalesce(draft_value, published_value), draft_is_ai = case when draft_value is null then false else draft_is_ai end,
             draft_updated_by = ${s.user.id}, draft_updated_at = now(),
             published_value = null, source_hash = null, published_by = null, published_at = null
       where resource_type = ${type} and resource_id = ${id} and locale = ${locale} and published_value is not null
       returning field`;
    if (!rows.length) throw new UserError("Nothing is published in this language.");
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "translations.unpublish", resourceType: `translation:${type}`,
      resourceId: id, metadata: { locale, fields: rows.map((r) => r.field as string) } });
  });
  invalidate("translations");
  return ok("Taken off the website. The text is kept as a draft.");
});

/**
 * Asks AI for draft translations of the fields that are missing or out of date
 * and have no draft yet. Saves them as drafts only.
 */
export const suggestTranslationAction = safeAction("translations.ai_suggest", async (fd) => {
  const s = await requireAction("content.manage");
  const { type, id, locale } = target(fd);
  if (!aiConfigured()) throw new UserError("AI suggestions need the Claude API key to be set up (ANTHROPIC_API_KEY).");
  const states = await loadFieldStates(type as ResourceType, id, locale);
  if (!states) throw new UserError("This item no longer exists.");
  const todo = states.filter((f) => (f.status === "missing" || f.status === "outdated") && !f.hasDraft && !isEmpty(f.english));
  if (!todo.length) return ok("Nothing to suggest: every field already has a translation or a draft.");
  // Same switch and shared limits as the other AI features (receipts, menu screenshots).
  if ((await getSetting<boolean>("ai.extraction_enabled")) === false) throw new UserError("AI features are turned off in Settings.");
  if (!(await rateLimit(`ai-user:${s.user.id}`, 30, 3600)) || !(await rateLimit("ai-global", 300, 86400))) {
    throw new UserError("AI limit reached. Try again later, or type the translation by hand.");
  }
  let result;
  try {
    result = await suggestTranslations(locale, todo.map((f) => ({ field: f.def.field, label: f.def.label, english: f.english! })));
  } catch (err) {
    if (err instanceof TranslationRefused || err instanceof ExtractionUnavailable) throw new UserError(err.message);
    logError("translations.ai_suggest_failed", err, { type, locale });
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "translations.ai_suggest", outcome: "failure", resourceType: `translation:${type}`, resourceId: id, metadata: { locale } });
    throw new UserError("The AI service couldn’t make a suggestion right now. You can try again or type the translation.");
  }
  const fields = todo.map((f) => f.def).filter((d) => result.values[d.field] !== undefined);
  await db().begin(async (tx) => {
    for (const def of fields) {
      let v = result.values[def.field];
      // Keep within the field's limits; a reviewer edits anything that was cut.
      v = Array.isArray(v) ? v.slice(0, 12).map((p) => p.slice(0, def.max)) : v.slice(0, def.max);
      await tx`
        insert into app.translations (resource_type, resource_id, field, locale, draft_value, draft_is_ai, draft_updated_by, draft_updated_at)
        values (${type}, ${id}, ${def.field}, ${locale}, ${tx.json(v as never)}, true, ${s.user.id}, now())
        on conflict (resource_type, resource_id, field, locale) do update
          set draft_value = excluded.draft_value, draft_is_ai = true, draft_updated_by = excluded.draft_updated_by, draft_updated_at = excluded.draft_updated_at`;
    }
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "translations.ai_suggest", resourceType: `translation:${type}`,
      resourceId: id, metadata: { locale, fields: fields.map((d) => d.field), model: result.model } });
  });
  const missed = todo.length - fields.length;
  return ok(`AI suggested ${fields.length} field${fields.length === 1 ? "" : "s"} as drafts${missed ? ` (${missed} couldn’t be suggested)` : ""}. Check them with a fluent speaker before publishing.${result.notes ? ` AI note: ${result.notes}` : ""}`);
});
