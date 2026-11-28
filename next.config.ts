import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dashboard is per-request dynamic data (cookies for language + a live sheet),
  // so it runs as a normal dynamic route rather than a prerendered static shell.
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
