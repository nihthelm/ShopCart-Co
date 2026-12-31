import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Photo, Skeleton, Stars } from "../../components/common/ui";
import { useCart } from "../../hooks/useCart";
import { money } from "../../lib/format";
import type { Product } from "../../lib/types";

const ProductCard = ({ product, eager }: { product: Product; eager?: boolean }) => {
  const { add, quantityOf, busy } = useCart();
  const soldOut = product.stock === 0;
  const full = quantityOf(product._id) >= product.stock;
  return (
    <article className="group relative flex flex-col">
      <Photo src={product.images[0]} alt="" width={600} eager={eager} className={`aspect-4/5 rounded-md ${soldOut ? "opacity-60" : ""}`} />
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-sans text-sm font-medium tracking-normal">
            <Link to={`/products/${product._id}`} className="after:absolute after:inset-0 group-hover:underline">{product.name}</Link>
          </h3>
          <p className="mt-1 text-sm tabular-nums text-muted">{money(product.price)}{soldOut && " · Sold out"}</p>
          {product.ratingCount > 0 && <div className="mt-1.5"><Stars rating={product.ratingAvg} count={product.ratingCount} /></div>}
        </div>
        {!soldOut && (
          <button onClick={() => void add(product)} disabled={busy || full} aria-label={`Add ${product.name} to cart`}
            className="relative z-10 grid size-9 shrink-0 place-items-center rounded-full border border-ink/25 bg-white transition-colors hover:border-accent hover:bg-accent hover:text-white disabled:opacity-40">
            <Plus className="size-4" />
          </button>
        )}
      </div>
    </article>
  );
};

export const productGrid = "grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4";
export const ProductGridSkeleton = ({ count }: { count: number }) => (
  <div className={productGrid}>
    {Array.from({ length: count }, (_, i) => (
      <div key={i}><Skeleton className="aspect-4/5" /><Skeleton className="mt-3 h-4 w-3/4" /><Skeleton className="mt-2 h-4 w-1/4" /></div>
    ))}
  </div>
);

export default ProductCard;
