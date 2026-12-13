import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { CONTENT_KEYS, CONTENT_LABELS } from "@/lib/content";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { saveSocialAction } from "./actions";

export const metadata = { title: "Content" };

export default async function ContentPage() {
  await requirePage("content.manage");
  const sql = db();
  const [entries, timeline, media, social, translated] = await Promise.all([
    sql`select e.key, e.published_version, e.draft is not null as has_draft, e.draft_updated_at, v.published_at
          from app.content_entries e left join app.content_versions v on v.entry_key = e.key and v.version_no = e.published_version`,
    sql`select is_published from app.timeline_entries`,
    sql`select is_published from app.media_features`,
    sql`select * from app.social_posts order by created_at desc`,
    sql`select published_value is not null as published from app.translations`,
  ]);
  const byKey = new Map(entries.map((e) => [e.key as string, e]));
  return (
    <>
      <PageHeader title="Website content" description="Text blocks use a draft → preview → publish workflow with full version history. Only publish facts the owner has verified." />
      <Panel title="Text blocks" className="mb-6">
        <Table head={["Block", "Published", "Draft"]}>
          {CONTENT_KEYS.map((k) => {
            const e = byKey.get(k);
            return (
              <tr key={k}>
                <td className={td}><Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/content/${k}`}>{CONTENT_LABELS[k]}</Link></td>
                <td className={td}>{e?.published_version ? `v${e.published_version} · ${fmtDateTime(e.published_at as Date)}` : <Badge tone="yellow">not published</Badge>}</td>
                <td className={td}>{e?.has_draft ? <Badge tone="blue">unpublished draft · {fmtDateTime(e.draft_updated_at as Date)}</Badge> : "—"}</td>
              </tr>
            );
          })}
        </Table>
      </Panel>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { href: "/admin/content/journey", title: "Our Journey", text: "Dated story entries with real photos, shown on Our Story and the home page.", n: timeline.length, on: timeline.filter((t) => t.is_published).length, noun: "entries" },
          { href: "/admin/content/press", title: "Featured in", text: "Articles and blogs about the stall, with logo, verified date and link.", n: media.length, on: media.filter((m) => m.is_published).length, noun: "features" },
          { href: "/admin/content/translations", title: "Translations", text: "Chinese, Malay and Tamil versions of this text, the menu, journey and promotions. English shows until a translation is published.", n: translated.length, on: translated.filter((t) => t.published).length, noun: "translated fields" },
        ].map((c) => (
          <Link key={c.href} href={c.href} className="group rounded-2xl border border-line bg-white p-5 shadow-sm transition hover:border-charcoal/30 hover:shadow-md">
            <p className="font-display text-xl font-bold group-hover:text-leaf-deep">{c.title} →</p>
            <p className="mt-1 text-sm text-muted">{c.text}</p>
            <p className="mt-3 text-sm"><strong>{c.n}</strong> {c.noun} · <strong>{c.on}</strong> on the website</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Social media post links">
          <p className="mb-3 text-sm text-muted">Add links to your own Instagram/Facebook posts. The site shows them as links — it doesn&apos;t copy or scrape content.</p>
          <ul className="mb-4 space-y-2 text-sm">
            {social.map((p) => (
              <li key={p.id as string} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                <span className="truncate">{p.platform as string} · <a className="underline" href={p.post_url as string} target="_blank" rel="noopener noreferrer">{p.post_url as string}</a> {p.is_published ? <Badge tone="green">shown</Badge> : <Badge>hidden</Badge>}</span>
                <ActionForm action={saveSocialAction} hideSubmit className="space-y-0" confirm="Remove this link?">
                  <input type="hidden" name="id" value={p.id as string} /><input type="hidden" name="delete" value="on" />
                  <button className="text-xs font-semibold text-danger hover:underline">Remove</button>
                </ActionForm>
              </li>
            ))}
          </ul>
          <ActionForm action={saveSocialAction} submitLabel="Add link" resetOnSuccess>
            <Select label="Platform" name="platform" options={[{ value: "instagram", label: "Instagram" }, { value: "facebook", label: "Facebook" }]} />
            <Field label="Post link" name="post_url" type="url" required maxLength={500} placeholder="https://www.instagram.com/p/…" />
            <Field label="Caption to show (optional, your own words)" name="caption" maxLength={300} />
            <Checkbox label="Show on website" name="is_published" defaultChecked />
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
