import type { NextConfig } from "next";

// Mandi App ki tarah: Next.js khud server hai (server actions), data PostgreSQL me isi PC par.
const nextConfig: NextConfig = {
  trailingSlash: true,
  serverExternalPackages: ["pg", "bcryptjs"],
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
