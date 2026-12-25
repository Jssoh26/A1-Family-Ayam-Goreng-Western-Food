import { fmt } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { PageHeader } from "./PageHeader";

/** Legal and notice pages. `updated` is an ISO date (YYYY-MM-DD). `englishOnly` shows a note on translated pages whose body stays in English. */
export async function LegalPage({ title, updated, englishOnly = false, children }: { title: string; updated: string; englishOnly?: boolean; children: React.ReactNode }) {
  const { t, locale, intl } = await getI18n();
  const date = new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "Asia/Singapore" }).format(new Date(`${updated}T12:00:00+08:00`));
  return (
    <article>
      <PageHeader title={title}>{fmt(t.legal.lastUpdated, { date })}</PageHeader>
      <div className="site-wrap pb-20 pt-8 sm:pt-12">
      {englishOnly && locale !== "en" && t.legal.englishOnly && (
        <p className="mb-8 max-w-3xl rounded-xl border border-line bg-paper px-4 py-3 text-sm text-ink">{t.legal.englishOnly}</p>
      )}
      <div lang={englishOnly ? "en-SG" : undefined}
        className="max-w-3xl space-y-5 leading-relaxed text-ink [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_a]:underline">
        {children}
      </div>
      </div>
    </article>
  );
}
