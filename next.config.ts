import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Receipts can be up to 5 MB (ADR-033); the default action limit is 1 MB.
    // The extra room is for the form's other fields and multipart overhead.
    serverActions: { bodySizeLimit: "6mb" },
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
