import Image from "next/image";
import Link from "next/link";
import { button } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <main className="tile-bg flex min-h-dvh items-center justify-center px-6 py-16 text-center">
      <div className="max-w-md">
        <Image src="/brand/a1-logo-256.webp" alt="" width={120} height={120} className="mx-auto rounded-full ring-4 ring-yolk" />
        <p className="mt-6 text-sm font-bold uppercase tracking-[0.25em] text-chili">404</p>
        <h1 className="mt-2 font-display text-4xl font-bold">This plate is empty</h1>
        <p className="mt-3 text-muted">We couldn&apos;t find that page. It may have moved, or the dish is no longer on the menu.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/" className={button("primary", "md")}>Go home</Link>
          <Link href="/menu" className={button("outline", "md")}>See the menu</Link>
        </div>
      </div>
    </main>
  );
}
