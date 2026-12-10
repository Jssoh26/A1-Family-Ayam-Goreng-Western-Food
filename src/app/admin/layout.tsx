import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · A1 Family Admin" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-cream text-ink">{children}</div>;
}
