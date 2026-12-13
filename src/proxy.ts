import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALE_HEADER, isLocale, localePath, splitLocale, type Locale } from "@/i18n/config";

// Runs before every page request:
//  1. Sets a per-request nonce-based Content-Security-Policy.
//  2. Optimistically redirects visitors without a session cookie away from
//     /admin pages. This is a UX shortcut only — real authentication and
//     authorisation happen server-side in every admin page, Server Action
//     and API route (src/lib/auth/guard.ts).
//  3. Routes public pages by language: "/menu" is served as English (internally
//     /en/menu), "/zh/menu" etc. as Chinese, Malay or Tamil, and "/en/menu"
//     redirects to "/menu" so each page has one English address. A visitor who
//     picked a language (cookie) is sent to that language's version when they
//     open an unprefixed address directly (bookmark, typed URL, search result).
//     In-app navigation and link prefetches are never redirected: links on the
//     site already point at the right language, and a prefetch made while the
//     cookie said "zh" must not turn the "English" link into a Chinese page.
const PUBLIC_ADMIN_PATHS = ["/admin/login", "/admin/reset", "/admin/invite", "/admin/forgot"];

/** Public website pages (not admin, API, media, Next internals or files). */
const NOT_PAGES = /^\/(admin|api|_next|media|brand|opengraph-image|twitter-image)(\/|$)/;
const isPublicPage = (pathname: string) => !NOT_PAGES.test(pathname) && !/\.[A-Za-z0-9]{2,5}$/.test(pathname);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isDev = process.env.NODE_ENV === "development";

  let locale: Locale = DEFAULT_LOCALE;
  let rewriteTo: URL | null = null;
  if (isPublicPage(pathname)) {
    const split = splitLocale(pathname);
    if (split.prefixed && split.locale === DEFAULT_LOCALE) {
      const url = request.nextUrl.clone();
      url.pathname = split.path.split("?")[0];
      return NextResponse.redirect(url, 308);
    }
    if (split.prefixed) {
      locale = split.locale;
    } else {
      const preferred = request.cookies.get(LOCALE_COOKIE)?.value;
      const isDocumentLoad = (request.method === "GET" || request.method === "HEAD")
        && !request.headers.has("rsc") && !request.headers.has("next-router-prefetch");
      if (isDocumentLoad && isLocale(preferred) && preferred !== DEFAULT_LOCALE) {
        const url = request.nextUrl.clone();
        url.pathname = localePath(preferred, pathname);
        url.search = search;
        return NextResponse.redirect(url, 307);
      }
      rewriteTo = request.nextUrl.clone();
      rewriteTo.pathname = pathname === "/" ? `/${DEFAULT_LOCALE}` : `/${DEFAULT_LOCALE}${pathname}`;
    }
  }

  if (pathname.startsWith("/admin") && !PUBLIC_ADMIN_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    const hasCookie = request.cookies.has("__Host-a1_session") || request.cookies.has("a1_session");
    if (!hasCookie) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' blob: data: https://*.ggpht.com https://*.googleusercontent.com https://www.onemap.gov.sg",
    // Instagram's own video files (played in the on-page player for synced posts).
    "media-src 'self' https://*.cdninstagram.com https://*.fbcdn.net",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self'",
    "frame-src https://challenges.cloudflare.com https://www.instagram.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set(LOCALE_HEADER, locale);
  const response = rewriteTo
    ? NextResponse.rewrite(rewriteTo, { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Prefetch requests are included too: they need the same language routing.
  matcher: ["/((?!api|_next/static|_next/image|media|icon.png|apple-icon.png|favicon.ico|robots.txt|sitemap.xml|brand/).*)"],
};
