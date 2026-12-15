import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

/**
 * Só as páginas do próprio produto. As páginas de agendamento das barbearias
 * (/slug) ficam de fora: levam noindex até a barbearia pedir para aparecer.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await getSiteUrl();
  return ["", "/cadastro", "/demo-barbearia", "/privacidade"].map((path) => ({ url: `${base}${path}` }));
}
