"use client";

import { useEffect, useMemo, useState } from "react";
import ProductCard from "./ProductCard";
import type { Category, Product } from "@/data/products";
import { CloseIcon } from "@/components/ui/Icons";
import { getStoredProducts, syncProductsFromSupabase } from "@/lib/admin-store";

type Sort = "featured" | "price-asc" | "price-desc" | "new";

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export default function CatalogView({
  products: initialProducts,
  categories,
  initialCategory = "all",
  initialSearch = "",
}: {
  products: Product[];
  categories: Category[];
  initialCategory?: string;
  initialSearch?: string;
}) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [category, setCategory] = useState<string>(initialCategory);
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch);
  const [sort, setSort] = useState<Sort>("featured");

  useEffect(() => {
    if (initialProducts && initialProducts.length > 0) {
      try {
        window.localStorage.setItem(
          "gizzar_admin_products_v4",
          JSON.stringify(initialProducts)
        );
      } catch {
        // ignore
      }
    }
    void syncProductsFromSupabase().then((remote) => {
      if (remote) setProducts(remote);
    });

    const handleUpdate = () => setProducts(getStoredProducts());
    window.addEventListener("gizzar_products_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("gizzar_products_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [initialProducts]);

  const list = useMemo(() => {
    const query = normalizeText(searchQuery.trim());
    const filtered = products.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!query) return true;
      const haystack = normalizeText(
        `${p.name} ${p.shortDescription} ${p.category}`
      );
      return haystack.includes(query);
    });
    const sorted = [...filtered];
    if (sort === "price-asc") sorted.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") sorted.sort((a, b) => b.price - a.price);
    if (sort === "new") sorted.sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew));
    if (sort === "featured")
      sorted.sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
    return sorted;
  }, [products, category, searchQuery, sort]);

  return (
    <div>
      <div className="sticky top-[68px] z-20 -mx-5 mb-8 flex flex-col gap-3 border-b border-stone/60 bg-ivory/90 px-5 py-3 backdrop-blur-xl sm:top-20 sm:mx-0 sm:rounded-3xl sm:border sm:px-4 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {[{ id: "all", name: "Todas" }, ...categories].map((c) => (
            <button
              key={c.id}
              id={`filter-${c.id}`}
              onClick={() => setCategory(c.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wider transition cursor-pointer ${
                category === c.id
                  ? "bg-ink text-ivory"
                  : "text-taupe hover:bg-sand hover:text-ink"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative flex-1 sm:w-52 sm:flex-initial">
            <input
              id="catalog-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar bolsa..."
              aria-label="Buscar bolsa no catálogo"
              className="w-full rounded-full border border-stone bg-white py-2 pl-4 pr-8 text-xs font-medium text-ink placeholder:text-taupe/70 outline-none focus:border-gold"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-taupe hover:text-ink cursor-pointer"
              >
                <CloseIcon size={13} />
              </button>
            )}
          </div>
          <span className="hidden text-xs text-taupe sm:inline">
            {list.length} {list.length === 1 ? "produto" : "produtos"}
          </span>
          <select
            id="catalog-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="cursor-pointer rounded-full border border-stone bg-white px-4 py-2 text-xs font-medium text-ink outline-none focus:border-gold"
            aria-label="Ordenar produtos"
          >
            <option value="featured">Destaques</option>
            <option value="new">Novidades</option>
            <option value="price-asc">Menor preço</option>
            <option value="price-desc">Maior preço</option>
          </select>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-3xl border border-stone/60 bg-white/70 p-12 text-center">
          <p className="font-display text-2xl text-ink">
            Nenhuma peça encontrada no momento
          </p>
          <p className="mt-2 text-sm text-taupe">
            Experimente limpar a busca ou selecionar outra categoria acima para ver mais modelos.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setSearchQuery("");
            }}
            className="btn-outline mt-6 text-xs cursor-pointer"
          >
            Ver todas as peças
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((p, i) => (
            <div
              key={p.id}
              className="animate-fade-up"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <ProductCard product={p} priority={i < 4} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
