import Link from "next/link";
import { Mascot } from "@/components/site/Mascot";
import { button } from "@/components/ui/styles";
import { getI18n } from "@/i18n/server";

/** Addresses that match no page at all. The proxy tells us the visitor's language (English by default). */
export default async function NotFound() {
  const { t, href } = await getI18n();
  return (
    <main className="tile-bg flex min-h-dvh items-center justify-center px-6 py-16 text-center">
      <div className="max-w-md">
        <Mascot src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={120} height={120} sizes="120px" blink className="mx-auto w-fit" imageClassName="size-[120px] rounded-full ring-4 ring-yolk" />
        <p className="mt-6 text-sm font-bold uppercase tracking-[0.25em] text-chili-deep">404</p>
        <h1 className="mt-2 font-display text-4xl font-bold">{t.notFound.title}</h1>
        <p className="mt-3 text-muted">{t.notFound.body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={href("/")} className={button("primary", "md")}>{t.notFound.home}</Link>
          <Link href={href("/menu")} className={button("outline", "md")}>{t.common.seeMenu}</Link>
        </div>
      </div>
    </main>
  );
}
