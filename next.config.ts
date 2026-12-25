import type { NextConfig } from "next";

// Next.js khud server hai (server actions). Data Turso (SQLite) ki file me isi PC par, internet ho to Turso Cloud se sync.
const nextConfig: NextConfig = {
  // Update ke waqt naya build alag folder me banta hai, chalti app ko chhede baghair
  distDir: process.env.NEXT_DIST_DIR || ".next",
  trailingSlash: true,
  serverExternalPackages: ["@tursodatabase/sync", "bcryptjs"],
  // Online website (Vercel, Linux) par Turso ka Linux wala hissa bhi saath jaye
  outputFileTracingIncludes: { "/**": ["./node_modules/@tursodatabase/sync-linux-x64-gnu/**"] },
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
