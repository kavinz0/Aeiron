import type { NextConfig } from "next";

// The FastAPI backend serves /api/*. Locally it runs on :8000; in deployment set BACKEND_URL.
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return process.env.BACKEND_URL === "same-origin" ? [] : [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
