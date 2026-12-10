import Link from "next/link";
import { getContent } from "@/lib/content";

export async function AnnouncementBar() {
  const a = await getContent("announcement");
  if (!a?.enabled || !a.message) return null;
  const inner = <span>{a.message}</span>;
  return (
    <div className="bg-yolk px-4 py-2 text-center text-sm font-semibold text-charcoal">
      {a.href ? (a.href.startsWith("/") ? <Link href={a.href} className="underline-offset-2 hover:underline">{inner}</Link> : <a href={a.href} target="_blank" rel="noopener noreferrer" className="hover:underline">{inner}</a>) : inner}
    </div>
  );
}
