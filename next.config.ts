import type { NextConfig } from "next";

// Security headers that do not depend on a per-request nonce. The
// Content-Security-Policy (with nonce) is set in src/proxy.ts.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2", "exceljs"],
  experimental: {
    // Receipt attachments and menu photos are uploaded through Server Actions
    // (validated server-side: size limit from settings, magic bytes, PDF checks).
    serverActions: { bodySizeLimit: "11mb" },
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  // The logo was replaced in Dec 2026 (originals kept in assets/source/previous-logo/).
  // Old URLs may still be cached by search engines or shared links, so send them to the new files.
  async redirects() {
    return [
      { source: "/brand/a1-logo.png", destination: "/brand/a1-family-ayam-goreng-logo.png", permanent: true },
      { source: "/brand/a1-logo-256.webp", destination: "/brand/a1-family-ayam-goreng-logo-badge.webp", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }] },
      { source: "/api/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
