import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Áreas que exigem login ou não fazem sentido no Google.
      disallow: ["/admin", "/api", "/superadmin", "/login", "/esqueci-senha", "/nova-senha", "/poster", "/h/"],
    },
    sitemap: `${await getSiteUrl()}/sitemap.xml`,
  };
}
