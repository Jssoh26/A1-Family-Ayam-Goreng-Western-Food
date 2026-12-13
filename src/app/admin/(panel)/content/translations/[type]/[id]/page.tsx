import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm, SubmitButton } from "@/components/ui/ActionForm";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Checkbox, TextArea } from "@/components/ui/Field";
import { button } from "@/components/ui/styles";
import { LANG_TAG, LOCALE_NAMES, localePath } from "@/i18n/config";
import { aiConfigured } from "@/lib/ai/extract";
import { requirePage } from "@/lib/auth/guard";
import { fmtDateTime } from "@/lib/format";
import { TRANSLATION_LOCALES, TYPE_LABELS, type ResourceType, type TranslationLocale, type TranslationValue } from "@/lib/translations";
import { STATUS_LABEL, listResources, loadFieldStates, type FieldStatus } from "@/lib/translations-admin";
import { saveTranslationAction, suggestTranslationAction, unpublishTranslationAction } from "../../actions";

export const metadata = { title: "Translation" };

const TONE: Record<FieldStatus, Tone> = { published: "green", outdated: "orange", draft: "blue", missing: "red", none: "neutral" };
const asText = (v: TranslationValue | null) => (v == null ? "" : Array.isArray(v) ? v.join("\n\n") : v);

type Props = { params: Promise<{ type: string; id: string }>; searchParams: Promise<{ lang?: string }> };

export default async function TranslationEditPage({ params, searchParams }: Props) {
  await requirePage("content.manage");
  const { type: rawType, id: rawId } = await params;
  const id = decodeURIComponent(rawId);
  if (!(Object.keys(TYPE_LABELS) as string[]).includes(rawType)) notFound();
  const type = rawType as ResourceType;
  const { lang } = await searchParams;
  const locale: TranslationLocale = TRANSLATION_LOCALES.includes(lang as TranslationLocale) ? (lang as TranslationLocale) : "zh";
  const [resource, ...others] = await Promise.all([
    listResources().then((all) => all.find((r) => r.type === type && r.id === id)),
    ...TRANSLATION_LOCALES.map((l) => loadFieldStates(type, id, l)),
  ]);
  const fields = others[TRANSLATION_LOCALES.indexOf(locale)];
  if (!resource || !fields) notFound();
  const base = `/admin/content/translations/${type}/${encodeURIComponent(id)}`;
  const translatable = fields.filter((f) => f.status !== "none");
  const anyAi = translatable.some((f) => f.draftIsAi && f.hasDraft);
  const anyPublished = fields.some((f) => f.published !== null);
  const toSuggest = translatable.filter((f) => (f.status === "missing" || f.status === "outdated") && !f.hasDraft).length;
  const ai = aiConfigured();
  const tag = LANG_TAG[locale];

  return (
    <>
      <PageHeader title={resource.label} back={{ href: "/admin/content/translations", label: "Translations" }}
        description={<>{resource.context}. Type the {LOCALE_NAMES[locale]} text next to the English. <strong>Save draft</strong> keeps it private; <strong>Publish</strong> puts it on the website.</>}
        actions={<a href={localePath(locale, resource.publicPath)} target="_blank" rel="noopener noreferrer" className={button("outline", "md")}>Open {LOCALE_NAMES[locale]} page ↗</a>} />

      <nav aria-label="Language" className="mb-5 flex flex-wrap gap-2">
        {TRANSLATION_LOCALES.map((l, i) => {
          const st = others[i] ?? [];
          const todo = st.filter((f) => f.status === "missing" || f.status === "outdated").length;
          return (
            <Link key={l} href={`${base}?lang=${l}`} aria-current={l === locale ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${l === locale ? "bg-charcoal text-cream" : "bg-white ring-1 ring-line hover:bg-cream-deep"}`}>
              <span lang={LANG_TAG[l]}>{LOCALE_NAMES[l]}</span>
              {todo > 0 && <span className="rounded-full bg-danger px-1.5 text-xs text-white">{todo}</span>}
            </Link>
          );
        })}
      </nav>

      <Panel>
        <ActionForm action={saveTranslationAction} hideSubmit>
          <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} />
          <div className="space-y-6">
            {fields.map((f) => (
              <section key={f.def.field} className="grid gap-3 border-b border-line pb-6 last:border-0 lg:grid-cols-2" aria-labelledby={`h-${f.def.field}`}>
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <h3 id={`h-${f.def.field}`} className="text-sm font-bold">{f.def.label}</h3>
                    <Badge tone={TONE[f.status]}>{STATUS_LABEL[f.status]}</Badge>
                    {f.draftIsAi && f.hasDraft && <Badge tone="yellow">AI suggestion: check before publishing</Badge>}
                  </div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">English (shown now if not translated)</p>
                  <div lang="en-SG" className="whitespace-pre-line rounded-xl bg-cream-deep/60 px-3 py-2 text-sm">{asText(f.english) || <em className="text-muted">No English text yet. Add it first, then translate.</em>}</div>
                  {f.status === "outdated" && <p className="mt-2 text-xs text-[#9a4d0b]">The English was edited after this translation was published, so the website shows English for now. Update the translation and publish again.</p>}
                  {f.hasDraft && f.published !== null && (
                    <details className="mt-2 text-xs"><summary className="cursor-pointer text-muted">Currently published{f.publishedAt ? ` (${fmtDateTime(f.publishedAt)})` : ""}</summary>
                      <p lang={tag} className="mt-1 whitespace-pre-line">{asText(f.published)}</p></details>
                  )}
                </div>
                {f.status === "none" ? <p className="self-center text-sm text-muted">Nothing to translate.</p> : (
                  <TextArea label={`${LOCALE_NAMES[locale]}`} name={`f.${f.def.field}`} lang={tag}
                    rows={f.def.kind === "line" ? 2 : f.def.kind === "paragraphs" ? 10 : 5}
                    defaultValue={asText(f.hasDraft ? f.draft : f.published ?? f.draft)}
                    hint={f.def.kind === "paragraphs" ? "Leave a blank line between paragraphs." : f.def.kind === "line" ? `One line, up to ${f.def.max} characters.` : `Up to ${f.def.max} characters.`} />
                )}
              </section>
            ))}
          </div>
          {translatable.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              {anyAi && <Checkbox name="checked_by_speaker" label="Checked by a fluent speaker (needed to publish AI suggestions)" />}
              <div className="ml-auto flex flex-wrap gap-2">
                <SubmitButton label="Save draft" name="intent" value="draft" variant="outline" pendingLabel="Saving…" />
                <SubmitButton label="Publish" name="intent" value="publish" pendingLabel="Publishing…" />
              </div>
            </div>
          )}
        </ActionForm>
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Preview">
          <p className="mb-3 text-sm text-muted">How the {LOCALE_NAMES[locale]} text reads, drafts included. Fields without a translation show in English on the website.</p>
          <div lang={tag} className="space-y-3 rounded-2xl bg-cream p-4">
            {translatable.map((f) => {
              const v = f.hasDraft ? f.draft : f.published;
              return (
                <div key={f.def.field}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted" lang="en-SG">{f.def.label}{f.hasDraft ? " · draft" : ""}</p>
                  {v ? (Array.isArray(v) ? v.map((p, i) => <p key={i} className="mt-1">{p}</p>) : <p className="mt-1 whitespace-pre-line">{v}</p>)
                    : <p className="mt-1 text-muted" lang="en-SG">{asText(f.english)} <em>(English)</em></p>}
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel title="Other actions">
          <div className="space-y-5">
            <div>
              <p className="text-sm font-semibold">Suggest with AI</p>
              <p className="mb-2 text-sm text-muted">Fills in drafts for the fields that are missing or out of date. Nothing is published: a fluent speaker should check every suggestion. Food, allergen, price and promotion wording needs particular care.</p>
              {ai && toSuggest > 0 ? (
                <ActionForm action={suggestTranslationAction} hideSubmit>
                  <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} />
                  <SubmitButton label={`Suggest ${toSuggest} field${toSuggest === 1 ? "" : "s"}`} variant="outline" pendingLabel="Asking AI…" />
                </ActionForm>
              ) : (
                <p className="rounded-xl bg-cream-deep/60 px-3 py-2 text-sm text-muted">{!ai ? "Not available: the Claude API key isn’t set up." : "Nothing to suggest: every field has a translation or a draft."}</p>
              )}
            </div>
            {anyPublished && (
              <div>
                <p className="text-sm font-semibold">Take {LOCALE_NAMES[locale]} off the website</p>
                <p className="mb-2 text-sm text-muted">The website goes back to English for this item. The text is kept as a draft.</p>
                <ActionForm action={unpublishTranslationAction} hideSubmit confirm={{ title: `Show English instead of ${LOCALE_NAMES[locale]} for “${resource.label}”?`, confirmLabel: "Unpublish", tone: "danger" }}>
                  <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="locale" value={locale} />
                  <SubmitButton label="Unpublish" variant="danger" pendingLabel="Working…" />
                </ActionForm>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
