import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";

/** Legal and notice pages. `updated` is an ISO date (YYYY-MM-DD). `englishOnly` shows a note on translated pages whose body stays in English. */
export async function LegalPage({ title, updated, englishOnly = false, children }: { title: string; updated: string; englishOnly?: boolean; children: React.ReactNode }) {
  const { t, locale, intl } = await getI18n();
  const date = new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "Asia/Singapore" }).format(new Date(`${updated}T12:00:00+08:00`));
  return (
    <article className="safe-x mx-auto max-w-3xl pb-20 pt-10">
      <h1 className="font-display text-4xl font-bold tracking-tight text-charcoal">{title}</h1>
      <p className="mt-2 text-sm text-muted">{fmt(t.legal.lastUpdated, { date })}</p>
      {englishOnly && locale !== "en" && t.legal.englishOnly && (
        <p className="mt-4 rounded-xl border border-line bg-paper px-4 py-3 text-sm text-ink">{t.legal.englishOnly}</p>
      )}
      <div lang={englishOnly ? "en-SG" : undefined}
        className="mt-8 space-y-5 leading-relaxed text-ink [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_a]:underline">
        {children}
      </div>
    </article>
  );
}
