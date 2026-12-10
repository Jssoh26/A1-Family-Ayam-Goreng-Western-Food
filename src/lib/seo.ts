import type { Metadata } from "next";

export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export function pageMeta(opts: { title: string; description: string; path: string; image?: string }): Metadata {
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: opts.path },
    openGraph: { title: opts.title, description: opts.description, url: opts.path, images: [opts.image ?? "/opengraph-image"] },
    twitter: { card: "summary_large_image", title: opts.title, description: opts.description },
  };
}

/** JSON-LD must be serialised safely to prevent </script> injection. */
export function jsonLd(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
