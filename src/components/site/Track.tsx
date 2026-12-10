"use client";
import Link from "next/link";
import { track, type EventData, type EventType } from "./analytics";

/** A link that records an analytics event (if consented) when clicked. */
export function TrackedLink({ event, data, href, children, className, external, ...rest }: {
  event: EventType; data?: EventData; href: string; children: React.ReactNode; className?: string; external?: boolean;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const onClick = () => track(event, data);
  if (external || /^(https?:|tel:|mailto:)/.test(href)) {
    return (
      <a href={href} className={className} onClick={onClick} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...rest}>
        {children}
      </a>
    );
  }
  return <Link href={href} className={className} onClick={onClick} {...rest}>{children}</Link>;
}
