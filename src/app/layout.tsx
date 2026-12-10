import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["SOFT", "WONK", "opsz"] });
const sans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });

const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "A1 Family Ayam Goreng & Western Food — Old-School Western, Heart of Singapore",
    template: "%s · A1 Family Ayam Goreng & Western Food",
  },
  description:
    "Old-school Singapore kopitiam Western food — fried chicken, chicken chop and familiar flavours. Registered in Singapore since 2000.",
  applicationName: "A1 Family Ayam Goreng & Western Food",
  openGraph: { type: "website", locale: "en_SG", siteName: "A1 Family Ayam Goreng & Western Food" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1d1a16",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Reading the request headers opts every route into dynamic rendering, which
  // the per-request CSP nonce (set in src/proxy.ts) requires.
  await headers();
  return (
    <html lang="en-SG" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
