"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { PublicInstagramPost } from "@/lib/instagram";
import { cx } from "../ui/styles";
import { ExternalIcon, InstagramIcon } from "./Icons";
import { InstagramEmbed } from "./InstagramEmbed";
import { track } from "./analytics";

export interface IgLabels {
  photo: string; reel: string; video: string; album: string;
  play: string; close: string; openOnInstagram: string; newTab: string;
  videoFrom: string; postFrom: string; likes: [string, string]; comments: [string, string]; reportedOn: string;
}

const date = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }).format(new Date(iso));
const short = (s: string | null, n: number) => (s ? (s.length > n ? `${s.replace(/\s+/g, " ").slice(0, n - 1).trimEnd()}…` : s.replace(/\s+/g, " ")) : "");

function kind(p: PublicInstagramPost, l: IgLabels) {
  if (p.mediaType === "VIDEO") return p.isReel ? l.reel : l.video;
  return p.mediaType === "CAROUSEL_ALBUM" ? l.album : l.photo;
}

/** Real counts only, and only when Instagram reported them. */
function Metrics({ p, l, locale, className }: { p: PublicInstagramPost; l: IgLabels; locale: string; className?: string }) {
  if (p.likeCount === null && p.commentsCount === null) return null;
  const n = (v: number, [one, many]: [string, string]) => `${v.toLocaleString(locale)} ${v === 1 ? one : many}`;
  const parts = [p.likeCount !== null && n(p.likeCount, l.likes), p.commentsCount !== null && n(p.commentsCount, l.comments)].filter(Boolean);
  return <p className={cx("text-xs", className)} title={p.metricsAt ? `${l.reportedOn} ${date(p.metricsAt, locale)}` : undefined}>{parts.join(" · ")}</p>;
}

/**
 * One Instagram post as a card: the real cover image, the account, a short caption and
 * a type badge. Videos and Reels open a player on this page (Instagram's own video file
 * while its signed link is valid, otherwise Instagram's official embed player); photos
 * and albums open the original post on Instagram.
 */
export function InstagramPostCard({ p, large, l, locale }: { p: PublicInstagramPost; large?: boolean; l: IgLabels; locale: string }) {
  const [open, setOpen] = useState(false);
  const isVideo = p.mediaType === "VIDEO";
  const alt = `${isVideo ? l.videoFrom : l.postFrom} @${p.username}${p.caption ? `: ${short(p.caption, 120)}` : ""}`;
  const body = (
    <>
      <Image src={p.image} alt={alt} fill sizes={large ? "(max-width: 1024px) 100vw, 420px" : "(max-width: 640px) 70vw, (max-width: 1024px) 50vw, 300px"}
        className="object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-charcoal/80 px-2.5 py-0.5 text-[0.7rem] font-semibold text-cream backdrop-blur">
        {kind(p, l)}
      </span>
      {isVideo && (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center">
          <span className={cx("flex items-center justify-center rounded-full bg-cream/90 text-charcoal shadow-xl ring-4 ring-white/30 transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none",
            large ? "size-20" : "size-14")}>
            <svg viewBox="0 0 24 24" className={large ? "ml-1 size-9" : "ml-0.5 size-6"} fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.4-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5z" /></svg>
          </span>
        </span>
      )}
      <span className={cx("absolute inset-x-0 bottom-0 block bg-gradient-to-t from-charcoal/95 via-charcoal/60 to-transparent text-left text-cream", large ? "p-5 pt-20" : "p-3 pt-12")}>
        {p.caption && <span className={cx("block", large ? "line-clamp-3 text-sm sm:text-base" : "line-clamp-2 text-xs")}>{p.caption}</span>}
        <span className={cx("mt-1.5 flex flex-wrap items-center gap-x-1.5 font-semibold", large ? "text-sm" : "text-xs")}>
          <InstagramIcon className="size-3.5 shrink-0" /><span className="truncate">@{p.username}</span>
          <span className="font-normal text-cream/75">· <time dateTime={p.postedAt}>{date(p.postedAt, locale)}</time></span>
        </span>
        {large && <Metrics p={p} l={l} locale={locale} className="mt-1 block text-cream/80" />}
      </span>
    </>
  );
  const card = cx("group relative block w-full overflow-hidden rounded-2xl bg-charcoal shadow-[var(--shadow-card)] focus-visible:outline-offset-4",
    large ? "aspect-[4/5]" : "aspect-square");
  return (
    <>
      {isVideo ? (
        <button type="button" className={card} aria-haspopup="dialog" aria-label={`${l.play}: ${alt}`}
          onClick={() => { setOpen(true); track("social_click"); }}>
          {body}
        </button>
      ) : (
        <a href={p.permalink} target="_blank" rel="noopener noreferrer" className={card} aria-label={`${alt} (${l.newTab})`}>{body}</a>
      )}
      {open && <PlayerDialog p={p} l={l} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Modal player. Only one can be open, so only one video ever plays; closing it stops playback. */
function PlayerDialog({ p, l, onClose }: { p: PublicInstagramPost; l: IgLabels; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [useEmbed, setUseEmbed] = useState(!p.videoUrl);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    const onCancel = () => onClose();
    d.addEventListener("close", onCancel);
    return () => d.removeEventListener("close", onCancel);
  }, [onClose]);
  return (
    <dialog ref={ref} aria-label={`@${p.username}`} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className="m-auto w-[min(92vw,30rem)] max-w-none overflow-visible bg-transparent p-0 backdrop:bg-charcoal/80 backdrop:backdrop-blur-sm">
      <div className="overflow-hidden rounded-2xl bg-charcoal text-cream shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <p className="flex min-w-0 items-center gap-2 text-sm font-semibold"><InstagramIcon className="size-4 shrink-0" /><span className="truncate">@{p.username}</span></p>
          <button type="button" onClick={() => ref.current?.close()} aria-label={l.close} autoFocus
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10">
            <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        </div>
        <div className="max-h-[78dvh] overflow-y-auto bg-black">
          {!useEmbed && p.videoUrl ? (
            // Instagram's own video file: native controls give play/pause, mute and fullscreen.
            <video src={p.videoUrl} poster={p.image} controls autoPlay playsInline preload="metadata" onError={() => setUseEmbed(true)}
              className="mx-auto block max-h-[72dvh] w-full bg-black object-contain" />
          ) : p.shortcode ? (
            <InstagramEmbed shortcode={p.shortcode} title={`${l.videoFrom} @${p.username}`} className="rounded-none" initialHeight={620} />
          ) : null}
        </div>
        <div className="space-y-2 px-4 py-3">
          {p.caption && <p className="line-clamp-3 text-sm text-cream/85">{p.caption}</p>}
          <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-yolk hover:underline">
            {l.openOnInstagram} <ExternalIcon /><span className="sr-only"> ({l.newTab})</span>
          </a>
        </div>
      </div>
    </dialog>
  );
}
