import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/","/dashboard","/projects","/account","/auth/","/billing"] }, sitemap: "https://cloud-check.good-ship.co.uk/sitemap.xml" };
}
