import type { MetadataRoute } from "next";
import { COMPETITORS } from "@/lib/competitors";
import { getSiteUrl } from "@/lib/site-url";

/**
 * Só as páginas do próprio produto. As páginas de agendamento das barbearias
 * (/slug) ficam de fora: levam noindex até a barbearia pedir para aparecer.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await getSiteUrl();
  const paths = ["", "/cadastro", "/demo-barbearia", "/privacidade", "/comparar", ...COMPETITORS.map((c) => `/comparar/${c.slug}`)];
  return paths.map((path) => ({ url: `${base}${path}` }));
}
