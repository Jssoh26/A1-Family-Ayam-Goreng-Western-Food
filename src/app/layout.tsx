import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { headers } from "next/headers";
import { DEFAULT_LOCALE, LANG_TAG, LOCALE_HEADER, isLocale } from "@/i18n/config";
import { MOTION_SCRIPT } from "@/lib/motion-pref";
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

/**
 * Only for browsers without JavaScript. Pages stream in behind an outline (loading.tsx), and React's script then swaps the outline for the
 * content, which it parks in hidden `div#S:…` at the end of the body. Without the script that swap never happens and the outline would stay
 * for ever, so here the outlines go and the parked content is shown where it belongs, between header and footer. The layer is declared at the
 * top of globals.css: Tailwind hides [hidden] with !important, and among important rules the earliest layer wins.
 */
const WITHOUT_SCRIPT = `body{display:flex;flex-direction:column}main~*{order:2}main~div[id^="S:"]{order:1}@layer no-script{main{min-height:0!important}main>[role=status],div[id^="S:"]>[role=status]{display:none!important}div[hidden][id^="S:"]{display:block!important}}`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Reading the request headers opts every route into dynamic rendering, which
  // the per-request CSP nonce (set in src/proxy.ts) requires.
  // The proxy also tells us the page's language (public pages; admin is English).
  const h = await headers();
  const lang = h.get(LOCALE_HEADER);
  // `data-site` switches on the site's motion (smooth anchors, hover lifts); `data-scroll-behavior` is the opt-in Next.js asks for when the CSS
  // sets `scroll-behavior: smooth` (it then switches smooth scrolling off for its own scroll-to-top on page changes).
  // Note: the proxy names a language for EVERY page it handles, and the admin counts as English, so admin pages carry both as well.
  // They were meant for public pages only; the admin has always run with them and works well, so that is left as it is (handover.md, section 10).
  const publicSite = isLocale(lang);
  return (
    // suppressHydrationWarning: the script below adds `data-motion` to this element before React takes over (this element only, not its children).
    <html lang={LANG_TAG[isLocale(lang) ? lang : DEFAULT_LOCALE]} className={`${display.variable} ${sans.variable}`}
      data-site={publicSite ? "" : undefined} data-scroll-behavior={publicSite ? "smooth" : undefined} suppressHydrationWarning>
      <head>
        {/* Decides "motion on or off" before the first paint, so nothing starts to move and then stops (lib/motion-pref.ts). The script is a
            constant in our own code; browsers hide a nonce from the page once they have read it, hence the second suppressHydrationWarning. */}
        <script nonce={h.get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: MOTION_SCRIPT }} />
        {publicSite && <noscript><style dangerouslySetInnerHTML={{ __html: WITHOUT_SCRIPT }} /></noscript>}
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
