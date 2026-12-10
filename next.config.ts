import type { NextConfig } from "next";

// Static export: app Firebase Hosting par chalegi aur service worker poori app offline cache karega.
// Server Actions, API routes aur SSR use nahi ho rahe.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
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
