import Image from "next/image";
import { PageHeader, Panel } from "@/components/admin/Page";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Field } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { IG_STATES, instagramFilters } from "@/lib/lists/instagram";
import { featuredCodes, MAX_FEATURED_EMBEDS } from "@/lib/instagram";
import {
  connectInstagramAction, setFeaturedInstagramAction, disconnectInstagramAction, instagramBulkAction, setInstagramPriorityAction, syncInstagramAction, toggleInstagramAccountAction,
} from "./actions";

export const metadata = { title: "Instagram" };

const BULK: BulkOp[] = [
  { op: "hide", label: "Hide", tone: "danger", confirm: { title: "Hide these posts from the website?", description: "They stay hidden after future syncs until you show them again.", confirmLabel: "Hide" } },
  { op: "show", label: "Show", confirm: { title: "Show these posts on the website?", confirmLabel: "Show" } },
  { op: "feature", label: "Feature", confirm: { title: "Feature these posts?", description: "Featured posts are shown first; the first one gets the large card.", confirmLabel: "Feature" } },
  { op: "unfeature", label: "Unfeature", confirm: { title: "Stop featuring these posts?", confirmLabel: "Unfeature" } },
];

const TYPE_LABEL = { IMAGE: "Photo", VIDEO: "Video", CAROUSEL_ALBUM: "Album" } as const;
const typeLabel = (type: keyof typeof TYPE_LABEL, product: string | null) => (type === "VIDEO" && product === "REELS" ? "Reel" : TYPE_LABEL[type]);

export default async function InstagramAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("content.manage");
  const sp = await searchParams;
  const sql = db();
  const f = instagramFilters(sql, sp);
  const [accounts, [{ total }]] = await Promise.all([
    // The token itself is never selected here: only whether one is stored.
    sql`select id, username, ig_user_id, token_ciphertext is not null as connected, token_expires_at, token_refreshed_at, is_active,
               last_sync_at, last_success_at, last_error, last_error_code,
               (select count(*)::int from app.instagram_posts p where p.account_id = a.id and p.removed_at is null) as posts
          from app.instagram_accounts a order by display_order, username`,
    sql`select count(*)::int as total from app.instagram_posts p join app.instagram_accounts a on a.id = p.account_id where ${f.where}`,
  ]);
  const featured = featuredCodes((await sql`select value from app.site_settings where key = 'instagram.featured_shortcodes'`)[0]?.value);
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/instagram");
  const rows = await sql`select p.*, a.username from app.instagram_posts p join app.instagram_accounts a on a.id = p.account_id
                          where ${f.where} order by ${f.order} limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  const anyConnected = accounts.some((a) => a.connected);

  return (
    <>
      <PageHeader title="Instagram" back={{ href: "/admin/content", label: "Website content" }}
        description="Posts from our Instagram accounts, fetched with Instagram's official API once a day (or when you press Sync now). Nothing is scraped. Like and comment counts come from Instagram; nothing is estimated."
        actions={anyConnected ? <ActionForm action={syncInstagramAction} submitLabel="Sync now" className="space-y-0"><span /></ActionForm> : undefined} />

      <details className="mb-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line" open={!anyConnected}>
        <summary className="cursor-pointer font-semibold">{anyConnected ? "How to connect an account" : "Pending configuration: how to connect an account"}</summary>
        <ol className="mt-3 list-inside list-decimal space-y-1 text-sm">
          <li>Make sure the Instagram account is a <strong>professional</strong> account (Business or Creator).</li>
          <li>In the Meta App Dashboard, create an app with the <strong>Instagram API with Instagram Login</strong> product and the <code>instagram_business_basic</code> permission.</li>
          <li>Under <em>Generate access tokens</em>, add the account and generate a token, then paste it below. Tokens are checked with Instagram, stored encrypted and never shown again.</li>
          <li>Tokens last about 60 days; the daily job renews them automatically. If one expires anyway, this page shows the error and you paste a new one.</li>
        </ol>
        {!anyConnected && <p className="mt-3 text-sm text-muted">Until an account is connected, the website shows the featured posts below (with Instagram&apos;s official player) and links to both Instagram profiles.</p>}
      </details>

      <Panel title="Featured posts" className="mb-6">
        <p className="text-sm text-muted">
          Paste Instagram post or Reel links, one per line, best first (up to {MAX_FEATURED_EMBEDS}). The first one is shown large on the home page with
          Instagram&apos;s official player, so its video plays on the website. This works before any account is connected, and for any public post,
          including collaborations and posts by visitors. If a post is deleted or made private, Instagram shows its own &ldquo;unavailable&rdquo; notice there.
        </p>
        <ActionForm action={setFeaturedInstagramAction} submitLabel="Save featured posts" className="mt-4 space-y-3">
          <label className="block text-sm font-semibold" htmlFor="ig-featured">Post links</label>
          <textarea id="ig-featured" name="links" rows={4} defaultValue={featured.map((c) => `https://www.instagram.com/p/${c}/`).join("\n")}
            className="w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-sm" placeholder="https://www.instagram.com/p/…/" />
        </ActionForm>
      </Panel>

      <div className="mb-8 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        {accounts.map((a) => (
          <Panel key={a.id as string} title={`@${a.username}`}
            actions={a.connected ? <Badge tone={a.last_error ? "red" : "green"}>{a.last_error ? "error" : "connected"}</Badge> : <Badge tone="yellow">not connected</Badge>}>
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Last successful sync</dt><dd>{a.last_success_at ? fmtDateTime(a.last_success_at as string) : "Never"}</dd></div>
              <div><dt className="text-muted">Last attempt</dt><dd>{a.last_sync_at ? fmtDateTime(a.last_sync_at as string) : "—"}</dd></div>
              <div><dt className="text-muted">Posts stored</dt><dd>{a.posts as number}</dd></div>
              <div><dt className="text-muted">Token</dt><dd>{!a.connected ? "—" : a.token_expires_at ? `renews automatically · expires ${fmtDate(a.token_expires_at as string)}` : "renews automatically (expiry known after the first renewal)"}</dd></div>
            </dl>
            {a.last_error && <p className="mt-3 rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger">Last error: {a.last_error as string}</p>}
            {!a.is_active && <p className="mt-3 rounded-xl bg-yolk/30 px-4 py-2 text-sm">Hidden: this account and its posts aren&apos;t shown on the website.</p>}
            <ActionForm action={connectInstagramAction} submitLabel={a.connected ? "Replace token" : "Connect"} resetOnSuccess className="mt-4 space-y-3">
              <input type="hidden" name="account_id" value={a.id as string} />
              <Field label={a.connected ? "New access token" : "Access token"} name="token" type="password" autoComplete="off" spellCheck={false} required
                hint="Long-lived token from the Meta App Dashboard. Checked against this account before it's saved." />
            </ActionForm>
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionForm action={toggleInstagramAccountAction} hideSubmit className="space-y-0">
                <input type="hidden" name="account_id" value={a.id as string} /><input type="hidden" name="active" value={a.is_active ? "0" : "1"} />
                <button className="rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-line hover:bg-cream-deep">{a.is_active ? "Hide account from website" : "Show account on website"}</button>
              </ActionForm>
              {a.connected && (
                <ActionForm action={disconnectInstagramAction} hideSubmit className="space-y-0"
                  confirm={{ title: `Disconnect @${a.username}?`, description: "The stored token is deleted and syncing stops. Posts already fetched stay until you hide them.", confirmLabel: "Disconnect", tone: "danger" }}>
                  <input type="hidden" name="account_id" value={a.id as string} />
                  <button className="rounded-full px-3 py-1 text-xs font-semibold text-danger ring-1 ring-danger/30 hover:bg-danger/10">Disconnect</button>
                </ActionForm>
              )}
            </div>
          </Panel>
        ))}
      </div>

      <h2 className="mb-3 font-display text-2xl font-bold">Posts</h2>
      <AdminList toolbar={<>
        <SearchBox placeholder="Caption or shortcode" />
        <FilterSelect name="state" label="Status" options={IG_STATES} />
        <FilterSelect name="account" label="Account" options={accounts.map((a) => ({ value: a.username as string, label: `@${a.username}` }))} />
        <ClearFilters keys={["q", "state", "account"]} />
      </>}>
        <DataTable noun="post" info={info} action={instagramBulkAction} bulk={BULK}
          empty={anyConnected ? "No posts match these filters." : "No posts yet. Connect an account above to fetch them."}
          columns={[{ label: "Post" }, { label: "Caption" }, { label: "Posted", sort: "posted" }, { label: "Likes · comments", sort: "engagement" }, { label: "Priority", sort: "priority" }, { label: "Status" }]}
          rows={rows.map((p) => ({
            id: p.id as string, label: (p.caption as string | null)?.slice(0, 60) || `Post ${p.shortcode ?? p.ig_media_id}`,
            muted: Boolean(p.is_hidden || p.removed_at), actionable: !p.removed_at,
            cells: cells(
              p.image_path ? <Image src={`/media/${p.image_path}`} alt="" width={64} height={64} className="size-14 rounded-lg object-cover" unoptimized />
                : <span className="flex size-14 items-center justify-center rounded-lg bg-cream-deep text-xs text-muted">no image</span>,
              <div className="max-w-xs">
                <p className="line-clamp-2 text-sm">{(p.caption as string | null) ?? <span className="text-muted">No caption</span>}</p>
                <p className="mt-1 text-xs text-muted">@{p.username as string} · {typeLabel(p.media_type as keyof typeof TYPE_LABEL, p.product_type as string | null)} · <a href={p.permalink as string} target="_blank" rel="noopener noreferrer" className="underline">Open on Instagram</a></p>
              </div>,
              <span className="whitespace-nowrap text-sm">{fmtDate(p.posted_at as string)}</span>,
              p.like_count === null && p.comments_count === null ? <span className="text-xs text-muted">not reported</span>
                : <span className="whitespace-nowrap text-sm">{p.like_count ?? "—"} · {p.comments_count ?? "—"}</span>,
              p.removed_at ? <span className="text-xs text-muted">—</span> : (
                <ActionForm action={setInstagramPriorityAction} hideSubmit className="flex items-end gap-1 space-y-0">
                  <input type="hidden" name="id" value={p.id as string} />
                  <label className="sr-only" htmlFor={`prio-${p.id}`}>Priority (0–100)</label>
                  <input id={`prio-${p.id}`} name="priority" type="number" min={0} max={100} defaultValue={p.priority as number}
                    className="w-16 rounded-lg border border-line bg-white px-2 py-1 text-sm" />
                  <button className="rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-line hover:bg-cream-deep">Set</button>
                </ActionForm>
              ),
              <span className="flex flex-wrap gap-1">
                {p.removed_at ? <Badge>removed on Instagram</Badge> : p.is_hidden ? <Badge tone="yellow">hidden</Badge> : p.image_path ? <Badge tone="green">on website</Badge> : <Badge>waiting for image</Badge>}
                {p.is_featured && <Badge tone="blue">featured</Badge>}
              </span>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
