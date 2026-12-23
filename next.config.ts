import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Semua halaman di app ini per-user (cookies), jadi Cache Components dimatikan.
  cacheComponents: false,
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
