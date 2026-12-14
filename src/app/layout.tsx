import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { headers } from "next/headers";
import { DEFAULT_LOCALE, LANG_TAG, LOCALE_HEADER, isLocale } from "@/i18n/config";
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
  // The proxy also tells us the page's language (public pages; admin is English).
  const h = await headers();
  const lang = h.get(LOCALE_HEADER);
  // Only public pages carry a locale header. `data-site` scopes the customer-site motion (smooth anchors, hover lifts,
  // cursor) so the admin keeps its plain behaviour; `data-scroll-behavior` is the opt-in Next.js asks for when the CSS
  // sets `scroll-behavior: smooth` (it then switches smooth scrolling off for its own scroll-to-top on page changes).
  const publicSite = isLocale(lang);
  return (
    <html lang={LANG_TAG[isLocale(lang) ? lang : DEFAULT_LOCALE]} className={`${display.variable} ${sans.variable}`}
      data-site={publicSite ? "" : undefined} data-scroll-behavior={publicSite ? "smooth" : undefined}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
