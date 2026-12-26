import type { NextConfig } from "next";

// Note: cacheComponents is intentionally omitted because this is an authenticated,
// real-time attendance app where pages and QR/auth API routes must always reflect
// live server state rather than prerendered caches.
const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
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
