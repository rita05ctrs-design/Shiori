import type { MetadataRoute } from "next";

const SITE_URL = process.env.RENDER_EXTERNAL_URL ?? "https://shiori-ba4a.onrender.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/auth/", "/settings", "/messages", "/library", "/stats", "/reset-password"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
