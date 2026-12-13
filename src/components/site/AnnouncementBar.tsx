import Link from "next/link";
import { contentFor } from "@/lib/localize";
import { getI18n } from "@/i18n/server";

export async function AnnouncementBar() {
  const { href, locale } = await getI18n();
  const a = await contentFor("announcement", locale);
  if (!a?.enabled || !a.message) return null;
  const inner = <span>{a.message}</span>;
  return (
    <div className="bg-yolk px-4 py-2 text-center text-sm font-semibold text-charcoal">
      {a.href ? (a.href.startsWith("/") ? <Link href={href(a.href)} className="underline-offset-2 hover:underline">{inner}</Link> : <a href={a.href} target="_blank" rel="noopener noreferrer" className="hover:underline">{inner}</a>) : inner}
    </div>
  );
}
