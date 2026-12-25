import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { PageHeader } from "./PageHeader";

export interface LegalSection { /** The address part after #. Links from elsewhere rely on it, so keep it once published. */ id: string; title: string; body: React.ReactNode }

/**
 * Legal and notice pages: an introduction, then sections, with an "On this page" list that leads to each of them. The list stays beside
 * the text on wide screens and is folded up above it on smaller ones.
 * `updated` is an ISO date (YYYY-MM-DD). `englishOnly` shows a note on translated pages whose body stays in English.
 */
export async function LegalPage({ title, updated, englishOnly = false, sections, children }: { title: string; updated: string; englishOnly?: boolean; sections: LegalSection[]; children?: React.ReactNode }) {
  const { t, locale, intl } = await getI18n();
  const date = new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "Asia/Singapore" }).format(new Date(`${updated}T12:00:00+08:00`));
  const lang = englishOnly ? "en-SG" : undefined;
  const contents = (
    <ol lang={lang} className="border-l border-line text-sm">
      {sections.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="-ml-px flex min-h-8 items-center border-l-2 border-transparent py-1 pl-4 text-muted transition-colors duration-200 hover:border-yolk-deep hover:text-charcoal pointer-coarse:min-h-11">{s.title}</a>
        </li>
      ))}
    </ol>
  );
  return (
    <article>
      <PageHeader title={title}>{fmt(t.legal.lastUpdated, { date })}</PageHeader>
      <div className="site-wrap grid gap-x-16 gap-y-8 pb-20 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,48rem)_minmax(0,1fr)]">
        <nav aria-label={t.legal.onThisPage} className="lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:self-start">
          <div className="hidden lg:block">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-chili-deep">{t.legal.onThisPage}</p>
            {contents}
          </div>
          <details className="group/contents rounded-xl border border-line bg-paper lg:hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold text-charcoal [&::-webkit-details-marker]:hidden">
              {t.legal.onThisPage}
              <svg viewBox="0 0 24 24" className="size-4 shrink-0 transition-[rotate] duration-200 group-open/contents:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
            </summary>
            <div className="px-4 pb-4">{contents}</div>
          </details>
        </nav>
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {englishOnly && locale !== "en" && t.legal.englishOnly && (
            <p className="mb-8 max-w-3xl rounded-xl border border-line bg-paper px-4 py-3 text-sm text-ink">{t.legal.englishOnly}</p>
          )}
          <div lang={lang} className="max-w-3xl space-y-5 leading-relaxed text-ink [&_:is(p,li,dd)_a]:underline [&_:is(p,li,dd)_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
            {children}
            {sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="space-y-5 pt-5">
                <h2 id={`${s.id}-title`} className="font-display text-2xl font-bold text-charcoal">{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
