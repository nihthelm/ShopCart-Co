import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Button, Empty, Failed, PageTitle, Pagination, WakingUp } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import { plural } from "../../lib/format";
import type { Category, ProductPage } from "../../lib/types";
import ProductCard, { productGrid, ProductGridSkeleton } from "./ProductCard";

const SORTS = [["newest", "Newest"], ["rating", "Best rated"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"]] as const;
const PRICES = [["", "Any price"], ["-25", "Under $25"], ["25-75", "$25 to $75"], ["75-150", "$75 to $150"], ["150-", "Over $150"]] as const;
const control = "h-10 rounded-md border border-ink/25 bg-white px-3 text-sm";

/** Filters live in the address, so a filtered page can be shared and the back button works. */
const ProductList = () => {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const page = Math.max(1, Number(get("page")) || 1);
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    if (!("page" in changes)) next.delete("page");
    for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
    setParams(next);
  };

  const [minPrice, maxPrice] = get("price").split("-");
  const query = { page, limit: 12, search: get("search"), category: get("category"), sort: get("sort") || "newest", minPrice, maxPrice, inStock: get("inStock") || "false" };
  const products = useQuery({
    queryKey: ["products", query],
    queryFn: async () => (await api.get<ProductPage>("/products", { params: query })).data,
    placeholderData: (previous) => previous,
  });
  const { data: categories = [] } = useQuery({ queryKey: ["categories"], queryFn: async () => (await api.get<Category[]>("/products/categories")).data });
  const filtered = ["search", "category", "price", "inStock"].some((key) => params.has(key));

  return (
    <>
      <PageTitle title={query.search ? `Results for “${query.search}”` : query.category || "All products"}>
        {products.data && <p className="text-sm text-muted" role="status">{plural(products.data.total, "product")}</p>}
      </PageTitle>

      <div className="mb-8 flex flex-col gap-4 border-y border-line py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Category">
          {["", ...categories.map((c) => c.name)].map((name) => (
            <button key={name} onClick={() => set({ category: name })} aria-pressed={query.category === name}
              className={`h-9 shrink-0 rounded-md px-3 text-sm ${query.category === name ? "bg-ink text-white" : "text-muted hover:bg-paper hover:text-ink"}`}>
              {name || "All"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-10 items-center gap-2 text-sm">
            <input type="checkbox" checked={query.inStock === "true"} onChange={(e) => set({ inStock: e.target.checked ? "true" : "" })} className="size-4 accent-accent" />In stock
          </label>
          <select aria-label="Price" value={get("price")} onChange={(e) => set({ price: e.target.value })} className={control}>
            {PRICES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Sort by" value={query.sort} onChange={(e) => set({ sort: e.target.value === "newest" ? "" : e.target.value })} className={control}>
            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      {products.isPending ? <><WakingUp /><ProductGridSkeleton count={8} /></>
        : products.isError ? <Failed message={errorMessage(products.error)} retry={() => void products.refetch()} />
        : products.data.products.length === 0
          ? <Empty title="Nothing matches" action={filtered && <Button variant="outline" onClick={() => setParams({})}>Clear filters</Button>}>Try fewer filters or a different word.</Empty>
          : (
            <div className={products.isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
              <h2 className="sr-only">Products</h2>
              <div className={productGrid}>{products.data.products.map((p, i) => <ProductCard key={p._id} product={p} eager={i < 4} />)}</div>
              <Pagination page={page} totalPages={products.data.totalPages} onChange={(next) => { set({ page: next > 1 ? String(next) : "" }); window.scrollTo(0, 0); }} />
            </div>
          )}
    </>
  );
};

export default ProductList;
