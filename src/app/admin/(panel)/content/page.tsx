import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { CONTENT_KEYS, CONTENT_LABELS } from "@/lib/content";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { saveMediaAction, saveSocialAction, saveTimelineAction } from "./actions";

export const metadata = { title: "Content" };

export default async function ContentPage() {
  await requirePage("content.manage");
  const sql = db();
  const [entries, timeline, media, social] = await Promise.all([
    sql`select e.key, e.published_version, e.draft is not null as has_draft, e.draft_updated_at, v.published_at
          from app.content_entries e left join app.content_versions v on v.entry_key = e.key and v.version_no = e.published_version`,
    sql`select * from app.timeline_entries order by year, display_order`,
    sql`select * from app.media_features order by display_order, year`,
    sql`select * from app.social_posts order by created_at desc`,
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

      <Panel title="Our Story timeline" className="mb-6">
        <p className="mb-3 text-sm text-muted">Only entries ticked “verified” can be published. Add sources wherever possible.</p>
        <div className="space-y-4">
          {[...timeline, null].map((t, i) => (
            <details key={(t?.id as string) ?? "new"} className="rounded-xl border border-line p-3" open={!t}>
              <summary className="cursor-pointer text-sm font-semibold">{t ? <>{t.year as number} — {t.title as string} {t.is_published ? <Badge tone="green">published</Badge> : <Badge>hidden</Badge>} {!t.is_verified && <Badge tone="yellow">unverified</Badge>}</> : "+ Add timeline entry"}</summary>
              <ActionForm action={saveTimelineAction} submitLabel="Save" className="mt-3" resetOnSuccess={!t}>
                {t && <input type="hidden" name="id" value={t.id as string} />}
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Year" name="year" type="number" required defaultValue={t ? String(t.year) : ""} />
                  <Field label="Date label" name="date_label" maxLength={40} defaultValue={(t?.date_label as string) ?? ""} hint="e.g. “10 Oct 2000” or “Today”" />
                  <Field label="Order" name="display_order" type="number" defaultValue={String(t?.display_order ?? i)} />
                  <Field label="Title" name="title" required maxLength={140} defaultValue={(t?.title as string) ?? ""} className="sm:col-span-3" />
                  <TextArea label="Text" name="body" required maxLength={2000} rows={3} defaultValue={(t?.body as string) ?? ""} className="sm:col-span-3" />
                  <Field label="Source name" name="source_label" maxLength={120} defaultValue={(t?.source_label as string) ?? ""} />
                  <Field label="Source link" name="source_url" type="url" maxLength={500} defaultValue={(t?.source_url as string) ?? ""} className="sm:col-span-2" />
                  <Checkbox label="Verified fact" name="is_verified" defaultChecked={Boolean(t?.is_verified)} />
                  <Checkbox label="Published" name="is_published" defaultChecked={Boolean(t?.is_published)} />
                  {t && <Checkbox label="Delete this entry" name="delete" />}
                </div>
              </ActionForm>
            </details>
          ))}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="As featured in">
          <div className="space-y-4">
            {[...media, null].map((m) => (
              <details key={(m?.id as string) ?? "new"} className="rounded-xl border border-line p-3" open={!m}>
                <summary className="cursor-pointer text-sm font-semibold">{m ? `${m.publication} (${m.year ?? "—"})` : "+ Add feature"}</summary>
                <ActionForm action={saveMediaAction} submitLabel="Save" className="mt-3" resetOnSuccess={!m}>
                  {m && <input type="hidden" name="id" value={m.id as string} />}
                  <Field label="Publication" name="publication" required maxLength={120} defaultValue={(m?.publication as string) ?? ""} />
                  <Field label="Article title" name="title" required maxLength={200} defaultValue={(m?.title as string) ?? ""} />
                  <Field label="Link" name="url" type="url" required maxLength={500} defaultValue={(m?.url as string) ?? ""} />
                  <Field label="Year" name="year" type="number" defaultValue={m?.year ? String(m.year) : ""} />
                  <TextArea label="Short summary (your own words — don't copy the article)" name="summary" maxLength={600} rows={2} defaultValue={(m?.summary as string) ?? ""} />
                  <Checkbox label="Published" name="is_published" defaultChecked={m ? Boolean(m.is_published) : true} />
                  {m && <Checkbox label="Remove" name="delete" />}
                </ActionForm>
              </details>
            ))}
          </div>
        </Panel>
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
