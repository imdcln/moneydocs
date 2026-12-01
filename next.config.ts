import type { NextConfig } from "next";

// In Electron, the app renders inside a BrowserWindow (which is effectively
// a frame). X-Frame-Options: DENY would block that, so we skip it when
// running in the desktop context. For the web deployment it stays DENY.
const IS_ELECTRON = process.env.ELECTRON === '1';

const securityHeaders = [
  ...(!IS_ELECTRON ? [{
    key: "X-Frame-Options",
    value: "DENY",
  }] : []),
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https: wss:",
      // Allow Electron BrowserWindow to render the app when running as desktop
      IS_ELECTRON ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Produce a self-contained server bundle for the Electron desktop build.
  // Only enable during production builds — enabling in dev causes the file watcher
  // to pick up .next/standalone writes and loop-recompile indefinitely.
  ...(process.env.NODE_ENV === 'production' ? { output: 'standalone' as const } : {}),

  async redirects() {
    return [
      {
        source: "/adjust-balance",
        destination: "/transactions/adjust-balance",
        permanent: false,
      },
      {
        source: "/admin/adjust-balance",
        destination: "/transactions/adjust-balance",
        permanent: false,
      },
      {
        source: "/admin",
        destination: "/",
        permanent: false,
      },
      {
        source: "/admin/:path*",
        destination: "/:path*",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // Allow service worker to be served with correct content-type & scope
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
