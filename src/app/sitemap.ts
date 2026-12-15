import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { products as defaultProducts } from "@/data/products";
import { fetchSupabaseProducts } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteConfig.url.replace(/\/$/, "");
  const dbProducts = await fetchSupabaseProducts();
  const catalog = dbProducts ?? defaultProducts;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/catalogo`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/sobre`, changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${baseUrl}/politica-de-privacidade`,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    { url: `${baseUrl}/meus-pedidos`, changeFrequency: "monthly", priority: 0.5 },
  ];

  const productRoutes: MetadataRoute.Sitemap = catalog.map((product) => ({
    url: `${baseUrl}/produto/${product.slug}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...productRoutes];
}
