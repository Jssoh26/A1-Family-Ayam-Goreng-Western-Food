import { AnnouncementBar } from "@/components/site/AnnouncementBar";
import { ConsentBanner } from "@/components/site/ConsentBanner";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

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
