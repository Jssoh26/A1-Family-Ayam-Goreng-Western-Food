import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnnouncementBar } from "@/components/site/AnnouncementBar";
import { ConsentBanner } from "@/components/site/ConsentBanner";
import { GrabFoodCta } from "@/components/site/GrabFoodCta";
import { SiteFooter } from "@/components/site/SiteFooter";
import { CursorFollower } from "@/components/site/CursorFollower";
import { HashScroll } from "@/components/site/HashScroll";
import { SiteHeader } from "@/components/site/SiteHeader";
import { I18nProvider } from "@/i18n/client";
import { OG_LOCALE, isLocale } from "@/i18n/config";
import { getMessages, pickClient } from "@/i18n/messages";
import { getPublicBusinessInfo } from "@/lib/settings";

// Render public pages when visited, not at build time, so a build never
// depends on reaching the database. Data is still cached (unstable_cache with
// tags), so this costs little per visit.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getMessages(lang);
  return {
    title: { default: t.meta.defaultTitle, template: "%s · A1 Family Ayam Goreng & Western Food" },
    description: t.meta.description,
    openGraph: { type: "website", locale: OG_LOCALE[lang], siteName: "A1 Family Ayam Goreng & Western Food" },
  };
}

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const info = await getPublicBusinessInfo();
  const t = getMessages(lang);
  return (
    <I18nProvider locale={lang} messages={pickClient(t)}>
      <AnnouncementBar />
      <SiteHeader instagram={info.instagram} facebook={info.facebook} />
      <main id="main" className="min-h-[60dvh]">{children}</main>
      <GrabFoodCta url={info.grabfoodUrl} listing={info.grabfoodListing} l={t.grab} />
      <SiteFooter />
      <CursorFollower />
      <HashScroll />
      <ConsentBanner />
    </I18nProvider>
  );
}
