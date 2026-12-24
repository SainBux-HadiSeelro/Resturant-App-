import type { NextConfig } from "next";

// Mandi App ki tarah: Next.js khud server hai (server actions), data PostgreSQL me isi PC par.
const nextConfig: NextConfig = {
  // Update ke waqt naya build alag folder me banta hai, chalti app ko chhede baghair
  distDir: process.env.NEXT_DIST_DIR || ".next",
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
