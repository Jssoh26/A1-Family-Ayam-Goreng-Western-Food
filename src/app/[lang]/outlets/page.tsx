import { OutletCard } from "@/components/site/OutletCard";
import { OutletMap } from "@/components/site/OutletMap";
import { OutletSelectable } from "@/components/site/OutletStatus";
import { Reveal } from "@/components/site/Reveal";
import { SectionHeading } from "@/components/site/SectionHeading";
import { TrackedLink } from "@/components/site/Track";
import { button } from "@/components/ui/styles";
import { i18nFor, pageLocale } from "@/i18n/server";
import { mapLabels, toMapOutlets } from "@/lib/outlet-view";
import { getPublicHolidays, getPublicOutlets } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";
import { getPublicBusinessInfo } from "@/lib/settings";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.outletsPage.metaTitle, description: t.outletsPage.metaDescription, path: "/outlets", locale });
}

export default async function OutletsPage({ params }: Props) {
  const { t } = i18nFor(await pageLocale(params));
  const p = t.outletsPage;
  const [outlets, info, holidays] = await Promise.all([getPublicOutlets(), getPublicBusinessInfo(), getPublicHolidays()]);
  const mapOutlets = toMapOutlets(outlets, holidays, (o) => `#${o.slug}`, new Date(), t.hours);
  const hasMap = mapOutlets.length > 0;
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <SectionHeading as="h1" eyebrow={p.eyebrow} title={p.title}>{p.intro}</SectionHeading>

      {outlets.length === 0 ? (
        <div className="mt-10 max-w-2xl rounded-2xl border border-line bg-paper p-8">
          <h2 className="font-display text-2xl font-bold">{p.pendingTitle}</h2>
          <p className="mt-3 text-muted">{p.pendingBody}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {info.facebook && <TrackedLink event="social_click" href={info.facebook} className={button("primary", "md")}>{p.facebookUpdates}</TrackedLink>}
            {info.instagram && <TrackedLink event="social_click" href={info.instagram} className={button("outline", "md")}>Instagram</TrackedLink>}
          </div>
        </div>
      ) : (
        <>
          <div className={`mt-10 grid gap-8 ${hasMap ? "lg:grid-cols-[1.15fr_1fr]" : ""}`}>
            {hasMap && (
              <div className="lg:sticky lg:top-24 lg:self-start">
                <OutletMap outlets={mapOutlets} holidays={holidays} labels={mapLabels(t)} />
              </div>
            )}
            <ul className={`grid gap-6 ${hasMap ? "" : "md:grid-cols-2"}`}>
              {outlets.map((o, i) => (
                <Reveal as="li" key={o.id} delay={i * 90}><OutletSelectable id={o.id}><OutletCard o={o} holidays={holidays} onMap={hasMap} /></OutletSelectable></Reveal>
              ))}
            </ul>
          </div>
          {info.hoursDisclaimer && (
            <p className="mt-8 rounded-2xl border border-line bg-paper px-5 py-4 text-sm text-ink">
              <span className="font-semibold">{t.outlet.pleaseNote} </span>{info.hoursDisclaimer}
            </p>
          )}
          <p className="mt-4 text-xs text-muted">{p.mapNote}</p>
        </>
      )}
    </div>
  );
}
