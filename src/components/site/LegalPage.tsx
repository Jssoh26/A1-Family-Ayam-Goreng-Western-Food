export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <article className="safe-x mx-auto max-w-3xl pb-20 pt-10">
      <h1 className="font-display text-4xl font-bold tracking-tight text-charcoal">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated: {updated}</p>
      <div className="mt-8 space-y-5 leading-relaxed text-ink [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_a]:underline">
        {children}
      </div>
    </article>
  );
}
