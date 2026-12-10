"use client";
import Link from "next/link";
import { button } from "@/components/ui/styles";

// Branded error boundary. Never shows technical details to visitors.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[70dvh] items-center justify-center px-6 py-16 text-center">
      <div className="max-w-md">
        <h1 className="font-display text-3xl font-bold">Something went wrong in the kitchen</h1>
        <p className="mt-3 text-muted">Sorry — this page couldn&apos;t load. Please try again in a moment.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button onClick={reset} className={button("primary", "md")}>Try again</button>
          <Link href="/" className={button("outline", "md")}>Home</Link>
        </div>
      </div>
    </main>
  );
}
