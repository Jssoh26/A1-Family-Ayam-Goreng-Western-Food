import Link from "next/link";
import { button } from "@/components/ui/styles";

export const metadata = { title: "No access" };

export default function Forbidden() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-6xl font-bold text-charcoal">403</p>
      <h1 className="text-xl font-semibold">You don&apos;t have access to that page</h1>
      <p className="max-w-sm text-sm text-muted">Your role doesn&apos;t include this permission. Ask an administrator if you need it. This attempt was logged.</p>
      <Link href="/admin/dashboard" className={button("primary")}>Back to dashboard</Link>
    </main>
  );
}
