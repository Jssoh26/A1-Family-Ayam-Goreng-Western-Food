import Image from "next/image";
import type { PublicInstagram, PublicInstagramPost } from "@/lib/instagram";
import { cx } from "../ui/styles";
import { ExternalIcon, InstagramIcon } from "./Icons";
import { Reveal } from "./Reveal";
import { TrackedLink } from "./Track";

const TYPE = { IMAGE: null, VIDEO: "Video", CAROUSEL_ALBUM: "Album" } as const;
const date = new Intl.DateTimeFormat("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" });

function altFor(p: PublicInstagramPost) {
  const cap = p.caption?.replace(/\s+/g, " ").slice(0, 120);
  return `Instagram ${p.mediaType === "VIDEO" ? "video" : "post"} from @${p.username}${cap ? `: ${cap}` : ""}`;
}

/** Real counts only, and only when Instagram reported them. */
function Metrics({ p, className }: { p: PublicInstagramPost; className?: string }) {
  if (p.likeCount === null && p.commentsCount === null) return null;
  const n = (v: number, word: string) => `${v.toLocaleString("en-SG")} ${word}${v === 1 ? "" : "s"}`;
  const parts = [p.likeCount !== null && n(p.likeCount, "like"), p.commentsCount !== null && n(p.commentsCount, "comment")].filter(Boolean);
  return <p className={cx("text-xs", className)} title={p.metricsAt ? `As reported by Instagram on ${date.format(new Date(p.metricsAt))}` : undefined}>{parts.join(" · ")}</p>;
}

function PostCard({ p, large, delay }: { p: PublicInstagramPost; large?: boolean; delay: number }) {
  const badge = TYPE[p.mediaType];
  return (
    <Reveal as="li" delay={delay} variant="scale" className={cx(large && "col-span-2 row-span-2")}>
      <a href={p.permalink} target="_blank" rel="noopener noreferrer"
        className="group relative block aspect-square overflow-hidden rounded-2xl bg-charcoal shadow-[var(--shadow-card)] focus-visible:outline-offset-4">
        {/* A still image only: videos are never autoplayed here; they open on Instagram. */}
        <Image src={p.image} alt={altFor(p)} fill sizes={large ? "(max-width: 640px) 100vw, 50vw" : "(max-width: 640px) 50vw, 25vw"}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
        {badge && <span className="absolute right-3 top-3 rounded-full bg-charcoal/80 px-2.5 py-0.5 text-[0.7rem] font-semibold text-cream">{badge}</span>}
        <div className={cx("absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/90 via-charcoal/50 to-transparent text-cream", large ? "p-5 pt-16" : "p-3 pt-10")}>
          {large && p.caption && <p className="line-clamp-3 text-sm sm:text-base">{p.caption}</p>}
          <p className={cx("font-semibold", large ? "mt-2 flex flex-wrap items-center gap-x-1.5 text-sm" : "text-xs")}>
            <span className="flex min-w-0 items-center gap-1.5"><InstagramIcon className="size-3.5 shrink-0" /><span className="truncate">@{p.username}</span></span>
            <span className={cx("font-normal text-cream/75", !large && "mt-0.5 block")}>{large && "· "}<time dateTime={p.postedAt}>{date.format(new Date(p.postedAt))}</time></span>
          </p>
          {large && <Metrics p={p} className="mt-1 text-cream/80" />}
          <span className="sr-only"> (opens Instagram in a new tab)</span>
        </div>
      </a>
    </Reveal>
  );
}

/**
 * One large card plus smaller ones. When no posts have been synced (the
 * integration isn't connected yet) it shows links to the accounts and the
 * featured post rather than pretending to have a feed.
 */
export function InstagramFeed({ data }: { data: PublicInstagram }) {
  const follow = (
    <div className="mt-8 flex flex-wrap gap-3">
      {data.accounts.map((a) => (
        <TrackedLink key={a.username} event="social_click" href={a.url}
          className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-cream transition hover:bg-charcoal/90">
          <InstagramIcon className="size-4" /> @{a.username}
        </TrackedLink>
      ))}
    </div>
  );

  if (!data.posts.length) {
    return (
      <>
        {data.featuredLinks.length > 0 && (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {data.featuredLinks.map((href) => (
              <li key={href}>
                <a href={href} target="_blank" rel="noopener noreferrer"
                  className="group flex items-center gap-4 rounded-2xl bg-paper p-5 shadow-[var(--shadow-card)] ring-1 ring-line transition hover:ring-charcoal/30">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white"><InstagramIcon className="size-6" /></span>
                  <span>
                    <span className="block font-semibold">See our featured post on Instagram</span>
                    <span className="flex items-center gap-1 text-sm text-muted">Opens instagram.com <ExternalIcon /></span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {follow}
      </>
    );
  }

  // One large card (2×2) plus four small ones fills two full rows on a 4-column grid
  // and three rows on a phone's 2-column grid. With fewer posts, all cards are equal.
  const hasLarge = data.posts.length >= 5;
  const posts = data.posts.slice(0, hasLarge ? 5 : 4);
  return (
    <>
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {posts.map((p, i) => <PostCard key={p.id} p={p} large={hasLarge && i === 0} delay={Math.min(i, 4) * 70} />)}
      </ul>
      <p className="mt-3 text-xs text-muted">Posts from our Instagram accounts. Posts we pick come first, then the ones with the most likes and comments.</p>
      {follow}
    </>
  );
}
