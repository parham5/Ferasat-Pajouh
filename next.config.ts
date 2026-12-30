import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  async rewrites() {
    // The durable Node host runs the same release without this variable.
    const origin = process.env.FERASAT_SERVICE_ORIGIN;
    if (!origin) {
      if (process.env.NETLIFY === "true") throw new Error("Configure FERASAT_SERVICE_ORIGIN before a Netlify build.");
      return [];
    }
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.origin !== origin || origin === process.env.APP_URL) {
      throw new Error("Use a separate HTTPS service origin with no path or credentials.");
    }
    return {
      beforeFiles: [
        { source: "/api/files/:path*", destination: origin + "/api/files/:path*" },
        { source: "/api/live", destination: origin + "/api/live" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/fa/:path*", destination: "/:path*", permanent: true },
      { source: "/en/en/:path*", destination: "/en/:path*", permanent: true },
      { source: "/course-finder", destination: "/finder", permanent: true },
      { source: "/en/course-finder", destination: "/en/finder", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
