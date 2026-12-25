import Image from "next/image";
import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="tile-bg flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mx-auto mb-6 flex w-fit items-center gap-3" aria-label="Back to the public website">
          <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={56} height={56} className="rounded-full" priority />
          <span className="font-display text-xl font-bold text-charcoal">A1 Family · Admin</span>
        </Link>
        <div className="rounded-[var(--radius-card)] border border-line/70 bg-paper p-6 shadow-[var(--shadow-card)] sm:p-8">{children}</div>
        <p className="mt-6 text-center text-xs text-muted">Authorised staff only. Sign-ins are logged (see our <Link href="/privacy#collect" className="underline underline-offset-4 hover:text-charcoal">Privacy Policy</Link>).</p>
      </div>
    </main>
  );
}
