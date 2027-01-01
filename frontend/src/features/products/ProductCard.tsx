import { Minus, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Photo, Skeleton, Stars } from "../../components/common/ui";
import { useCart } from "../../hooks/useCart";
import { money } from "../../lib/format";
import type { Product } from "../../lib/types";

const round = "grid size-9 place-items-center rounded-full transition-colors hover:bg-accent hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink";

const ProductCard = ({ product, eager }: { product: Product; eager?: boolean }) => {
  const { add, change, quantityOf } = useCart();
  const soldOut = product.stock === 0;
  const inCart = quantityOf(product._id);
  const full = inCart >= product.stock;
  return (
    <article className="group relative flex flex-col">
      <div className="relative">
        <Photo src={product.images[0]} alt="" width={400} sizes="(min-width: 1024px) 260px, 50vw" ratio="4:5" eager={eager} className={`aspect-4/5 rounded-md ${soldOut ? "opacity-60" : ""}`} />
        {!soldOut && (
          <div role="group" aria-label={`${product.name} in your cart`} className="absolute right-2 bottom-2 z-10 flex items-center rounded-full border border-ink/25 bg-white">
            {inCart > 0 && (
              <>
                <button onClick={() => change(product, -1)} aria-label={`Remove one ${product.name}`} className={round}><Minus className="size-4" /></button>
                <span aria-live="polite" className="min-w-6 text-center text-sm font-medium tabular-nums">{inCart}</span>
              </>
            )}
            <button onClick={() => (inCart ? change(product, 1) : void add(product))} disabled={full} title={full ? "That's all we have in stock" : undefined} aria-label={`Add ${product.name} to cart`} className={round}>
              <Plus className="size-4" />
            </button>
          </div>
        )}
      </div>
      <h3 className="mt-3 font-sans text-sm font-medium tracking-normal">
        <Link to={`/products/${product._id}`} className="after:absolute after:inset-0 group-hover:underline">{product.name}</Link>
      </h3>
      <p className="mt-1 text-sm tabular-nums text-muted">{money(product.price)}{soldOut && " · Sold out"}</p>
      {product.ratingCount > 0 && <div className="mt-1.5"><Stars rating={product.ratingAvg} count={product.ratingCount} /></div>}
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
