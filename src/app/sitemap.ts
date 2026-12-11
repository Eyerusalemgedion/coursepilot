import type { MetadataRoute } from "next";

// Only public pages belong in the sitemap.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return ["", "/privacy", "/sign-in", "/sign-up"].map((path) => ({ url: `${base}${path}` }));
}
