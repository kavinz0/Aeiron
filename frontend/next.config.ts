import type { NextConfig } from "next";

// The FastAPI backend serves /api/*. Locally it runs on :8000. On Vercel, vercel.json routes /api to the
// backend service before Next sees the request, so no rewrite is needed there.
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return process.env.VERCEL || process.env.BACKEND_URL === "same-origin" ? [] : [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
