import { cx } from "../ui/styles";

/** One quiet block in the colour of the text around it, so it suits the cream pages and the dark bands alike. The bands themselves never fade. */
const Bar = ({ className }: { className: string }) => <span className={cx("page-block block rounded-full bg-current/12", className)} />;

const Lines = ({ widths, className }: { widths: string[]; className: string }) => <span className="block space-y-3">{widths.map((w, i) => <Bar key={i} className={cx(className, w)} />)}</span>;

/** The opening of the inner pages (PageHeader). */
const Header = () => (
  <div className="tile-bg border-b border-line/70">
    <div className="site-wrap py-9 sm:py-14">
      <Bar className="h-3 w-24" />
      <Bar className="mt-5 h-9 w-64 max-w-full sm:h-12 sm:w-96" />
      <span className="mt-6 block max-w-xl"><Lines className="h-4" widths={["w-full", "w-2/3"]} /></span>
    </div>
  </div>
);

const DishCard = () => (
  <div className="page-block overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]">
    <span className="block aspect-[4/3] bg-current/6" />
    <span className="block space-y-3 p-3.5 sm:p-5"><span className="block h-4 w-3/4 rounded-full bg-current/12" /><span className="block h-5 w-20 rounded-full bg-current/12" /></span>
  </div>
);

/**
 * What a page looks like while its content is on its way: the outline of that very page, so the visitor sees at once that their click was
 * heard, the dark pages do not flash white first, and nothing jumps when the content arrives. No text and no progress is pretended.
 * `path` is the page's address without its language.
 */
export function PageSkeleton({ path, label }: { path: string; label: string }) {
  return (
    <div role="status" aria-label={label} className="min-h-[100dvh]">
      <div aria-hidden>{outline(path)}</div>
    </div>
  );
}

function outline(path: string) {
  if (path === "/") return (
    <div className="screen-section bg-charcoal text-cream">
      <div className="site-wrap my-auto grid items-center gap-[clamp(0.75rem,2.4svh,2rem)] pb-[clamp(0.75rem,2.4svh,2rem)] pt-1 sm:gap-10 sm:py-20 md:grid-cols-[1.25fr_1fr] md:py-28 lg:items-start">
        <div className="order-2 md:order-none">
          <Bar className="h-3 w-56 max-w-full" />
          <span className="mt-6 block space-y-4"><Bar className="h-10 w-4/5 sm:h-14" /><Bar className="h-10 w-full max-w-md sm:h-14" /></span>
          <span className="mt-8 block max-w-xl"><Lines className="h-4" widths={["w-full", "w-11/12", "w-2/3"]} /></span>
          <span className="mt-8 flex gap-3"><Bar className="h-13 w-44" /><Bar className="h-13 w-28" /></span>
        </div>
        <div className="order-1 md:order-none"><div className="hero-stage-box mx-auto"><div className="hero-stage" /></div></div>
      </div>
    </div>
  );
  if (path === "/our-story") return (
    <div className="bg-charcoal text-cream">
      <div className="safe-x mx-auto flex max-w-4xl flex-col items-center py-16 sm:py-24">
        <Bar className="h-3 w-32" /><Bar className="mt-7 h-10 w-full max-w-lg sm:h-14" /><Bar className="mt-8 h-6 w-3/4 max-w-sm" />
      </div>
    </div>
  );
  if (path.startsWith("/menu/")) return (
    <div className="site-wrap pt-8">
      <Bar className="h-4 w-40" />
      <div className="mt-6 grid gap-8 md:grid-cols-2 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
        <span className="page-block block aspect-square rounded-[var(--radius-card)] bg-current/6" />
        <div><Bar className="h-3 w-28" /><Bar className="mt-5 h-10 w-4/5 sm:h-12" /><Bar className="mt-6 h-7 w-28" /><span className="mt-8 block"><Lines className="h-4" widths={["w-full", "w-11/12", "w-1/2"]} /></span></div>
      </div>
    </div>
  );
  return (
    <>
      <Header />
      <div className="site-wrap pt-8 sm:pt-12">
        {path === "/menu" ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((n) => <DishCard key={n} />)}</div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">{[0, 1].map((n) => <span key={n} className="page-block block h-72 rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]" />)}</div>
        )}
      </div>
    </>
  );
}
