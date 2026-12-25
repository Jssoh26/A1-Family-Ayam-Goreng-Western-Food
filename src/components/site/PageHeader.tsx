import { SectionHeading } from "./SectionHeading";

/**
 * The top of an inner page (menu, outlets, promotions, reviews, contact, policies): eyebrow, title and introduction on the kopitiam
 * tile band, so these pages open the same way. `aside` is an optional picture on the right of wide screens.
 */
export function PageHeader({ eyebrow, title, aside, children }: { eyebrow?: string; title: string; aside?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="tile-bg border-b border-line/70">
      <div className="site-wrap flex items-center justify-between gap-12 py-9 sm:py-14">
        <SectionHeading as="h1" eyebrow={eyebrow} title={title}>{children}</SectionHeading>
        {aside && <div className="hidden shrink-0 lg:block">{aside}</div>}
      </div>
    </div>
  );
}
