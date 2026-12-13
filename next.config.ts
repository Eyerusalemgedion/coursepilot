import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Library files can be up to 20 MB (L5, ADR-038; receipts 5 MB, ADR-033);
    // the default action limit is 1 MB. The extra room is for the form's other
    // fields and multipart overhead. Each upload is still checked against its
    // own limit on the server.
    serverActions: { bodySizeLimit: "21mb" },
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
