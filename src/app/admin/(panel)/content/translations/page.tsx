import Link from "next/link";
import { PageHeader, Panel, Stat, Table, td } from "@/components/admin/Page";
import { Badge } from "@/components/ui/Badge";
import { LOCALE_NAMES } from "@/i18n/config";
import { requirePage } from "@/lib/auth/guard";
import { TRANSLATION_LOCALES, TYPE_LABELS, type ResourceType, type TranslationLocale } from "@/lib/translations";
import { listResources, overview, type Counts } from "@/lib/translations-admin";

export const metadata = { title: "Translations" };

type Search = Promise<{ show?: string; type?: string }>;

/** One badge summing up a language for one item. */
function Summary({ c }: { c: Counts }) {
  const total = c.published + c.outdated + c.draft + c.missing;
  if (total === 0) return <span className="text-xs text-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {c.published === total && <Badge tone="green">Published</Badge>}
      {c.outdated > 0 && <Badge tone="orange">English changed · {c.outdated}</Badge>}
      {c.missing > 0 && <Badge tone="red">Missing · {c.missing}</Badge>}
      {c.drafts > 0 && <Badge tone="blue">Draft · {c.drafts}</Badge>}
      {c.published > 0 && c.published < total && <Badge tone="neutral">{c.published}/{total} published</Badge>}
    </span>
  );
}

const needsWork = (c: Counts) => c.missing + c.outdated + c.drafts > 0;

export default async function TranslationsPage({ searchParams }: { searchParams: Search }) {
  await requirePage("content.manage");
  const sp = await searchParams;
  const show = sp.show === "all" ? "all" : "todo";
  const type = (Object.keys(TYPE_LABELS) as ResourceType[]).includes(sp.type as ResourceType) ? (sp.type as ResourceType) : null;
  const resources = await listResources();
  const counts = await overview(resources);
  const totals = Object.fromEntries(TRANSLATION_LOCALES.map((l) => {
    let published = 0, todo = 0;
    for (const r of resources) { const c = counts.get(`${r.type}:${r.id}`)![l]; published += c.published; todo += c.missing + c.outdated; }
    return [l, { published, todo }];
  })) as Record<TranslationLocale, { published: number; todo: number }>;
  const rows = resources.filter((r) => (!type || r.type === type) && (show === "all" || TRANSLATION_LOCALES.some((l) => needsWork(counts.get(`${r.type}:${r.id}`)![l]))));
  const qs = (p: Record<string, string | null>) => {
    const u = new URLSearchParams(); const v = { show, type, ...p };
    if (v.show === "all") u.set("show", "all");
    if (v.type) u.set("type", v.type);
    const s = u.toString(); return s ? `?${s}` : "";
  };
  const chip = (active: boolean) => `rounded-full px-3 py-1.5 text-sm font-semibold ${active ? "bg-charcoal text-cream" : "bg-white ring-1 ring-line hover:bg-cream-deep"}`;
  return (
    <>
      <PageHeader title="Translations" back={{ href: "/admin/content", label: "Website content" }}
        description={<>Chinese, Malay and Tamil versions of the text you edit in the admin panel. The website shows English until a translation is <strong>published</strong>, and goes back to English automatically if the English is edited later (“English changed”). Dish names, prices and addresses are never translated. Buttons, menus and other fixed website wording are translated separately and listed in the project notes for review.</>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {TRANSLATION_LOCALES.map((l) => <Stat key={l} label={LOCALE_NAMES[l]} value={`${totals[l].published} published`} sub={totals[l].todo ? `${totals[l].todo} fields to do` : "Nothing to do"} warn={totals[l].todo > 0} />)}
      </div>
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Link href={qs({ show: "todo" })} className={chip(show === "todo")}>Needs work</Link>
          <Link href={qs({ show: "all" })} className={chip(show === "all")}>Everything</Link>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden />
          <Link href={qs({ type: null })} className={chip(!type)}>All types</Link>
          {(Object.keys(TYPE_LABELS) as ResourceType[]).map((t) => <Link key={t} href={qs({ type: t })} className={chip(type === t)}>{TYPE_LABELS[t]}</Link>)}
        </div>
        <Table head={["Item", ...TRANSLATION_LOCALES.map((l) => LOCALE_NAMES[l])]}
          empty={show === "todo" ? "Everything here is translated and up to date." : "Nothing to translate yet."}>
          {rows.map((r) => (
            <tr key={`${r.type}:${r.id}`}>
              <td className={td}>
                <Link href={`/admin/content/translations/${r.type}/${encodeURIComponent(r.id)}`} className="font-semibold text-leaf-deep hover:underline">{r.label}</Link>
                <p className="text-xs text-muted">{r.context}</p>
              </td>
              {TRANSLATION_LOCALES.map((l) => (
                <td key={l} className={td}>
                  <Link href={`/admin/content/translations/${r.type}/${encodeURIComponent(r.id)}?lang=${l}`} className="block rounded-lg p-1 hover:bg-cream-deep" aria-label={`${r.label}: ${LOCALE_NAMES[l]}`}>
                    <Summary c={counts.get(`${r.type}:${r.id}`)![l]} />
                  </Link>
                </td>
              ))}
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
