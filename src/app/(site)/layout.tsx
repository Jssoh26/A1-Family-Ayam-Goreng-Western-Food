import { AnnouncementBar } from "@/components/site/AnnouncementBar";
import { ConsentBanner } from "@/components/site/ConsentBanner";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

// Render public pages when visited, not at build time, so a build never
// depends on reaching the database. Data is still cached (unstable_cache with
// tags), so this costs little per visit.
export const dynamic = "force-dynamic";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AnnouncementBar />
      <SiteHeader />
      <main id="main" className="min-h-[60dvh]">{children}</main>
      <SiteFooter />
      <ConsentBanner />
    </>
  );
}
