import type { MetadataRoute } from "next";

// Public pages may be indexed; the signed-in app and API may not.
export default function robots(): MetadataRoute.Robots {
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/sign-in", "/sign-up"],
      disallow: ["/api/", "/dashboard", "/settings", "/academic", "/tasks", "/learn", "/library", "/journal", "/history"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
