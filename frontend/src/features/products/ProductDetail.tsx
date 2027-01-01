import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Star } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Button, Failed, FormError, Photo, Quantity, Skeleton, Stars, Textarea, WakingUp } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useCart } from "../../hooks/useCart";
import { api, errorMessage } from "../../lib/api";
import { date, money, plural } from "../../lib/format";
import type { Product } from "../../lib/types";

const ReviewForm = ({ id }: { id: string }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const send = useMutation({
    mutationFn: () => api.post(`/products/${id}/reviews`, { rating, comment }),
    onSuccess: async () => { toast("Thanks for your review", "success"); setRating(0); setComment(""); await queryClient.invalidateQueries({ queryKey: ["product", id] }); },
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); send.mutate(); }} className="space-y-4 rounded-lg bg-paper p-5">
      <h3 className="text-lg">Write a review</h3>
      <p className="text-sm text-muted">Reviews open once your order has been delivered.</p>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Your rating</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="p-1 has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <span className="sr-only">{plural(n, "star")}</span>
              <Star aria-hidden className={`size-6 ${n <= rating ? "fill-ink text-ink" : "text-ink/30"}`} />
            </label>
          ))}
        </div>
      </fieldset>
      <Textarea label="Comment (optional)" value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} />
      <FormError>{send.isError && errorMessage(send.error)}</FormError>
      <Button type="submit" disabled={!rating} loading={send.isPending}>Post review</Button>
    </form>
  );
};

const ProductDetail = () => {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const { add, busy, quantityOf } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [qty, setQty] = useState(1);
  const [shown, setShown] = useState(0);

  const { data: product, isPending, error, refetch } = useQuery({ queryKey: ["product", id], queryFn: async () => (await api.get<Product>(`/products/${id}`)).data });
  const { data: wishlist = [] } = useQuery({ queryKey: ["wishlist"], queryFn: async () => (await api.get<Product[]>("/users/me/wishlist")).data, enabled: Boolean(user) });
  const saved = wishlist.some((p) => p._id === id);
  const toggle = useMutation({
    mutationFn: () => api.post(`/users/me/wishlist/${id}`),
    onSuccess: async () => { toast(saved ? "Removed from your wishlist" : "Saved to your wishlist", "success"); await queryClient.invalidateQueries({ queryKey: ["wishlist"] }); },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  if (isPending) return <><WakingUp /><div className="grid gap-10 md:grid-cols-2"><Skeleton className="aspect-4/5" /><div className="space-y-4"><Skeleton className="h-10 w-3/4" /><Skeleton className="h-6 w-1/4" /><Skeleton className="h-32" /></div></div></>;
  if (error) return <Failed message={errorMessage(error)} retry={() => void refetch()} />;

  const inCart = quantityOf(id);
  const left = Math.max(0, product.stock - inCart);
  const reviews = [...(product.reviews ?? [])].reverse();
  return (
    <>
      <title>{`${product.name} | ShopCart Co.`}</title>
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <Link to="/shop" className="hover:underline">Shop</Link>
        {product.category && <> / <Link to={`/shop?${new URLSearchParams({ category: product.category })}`} className="hover:underline">{product.category}</Link></>}
      </nav>
      <div className="grid gap-8 md:grid-cols-2 md:gap-14">
        <div>
          <Photo src={product.images[shown]} alt={product.name} width={640} sizes="(min-width: 768px) 50vw, 100vw" ratio="4:5" eager className="aspect-4/5 rounded-lg" />
          {product.images.length > 1 && (
            <div className="mt-3 flex gap-3">
              {product.images.map((src, i) => (
                <button key={src} onClick={() => setShown(i)} aria-label={`Photo ${i + 1}`} aria-pressed={i === shown} className={`size-18 overflow-hidden rounded-md ${i === shown ? "ring-2 ring-ink ring-offset-2" : "opacity-70 hover:opacity-100"}`}>
                  <Photo src={src} alt="" width={160} className="size-full" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="md:sticky md:top-24 md:self-start">
          <h1 className="text-3xl sm:text-4xl">{product.name}</h1>
          <p className="mt-3 text-xl tabular-nums">{money(product.price)}</p>
          {product.ratingCount > 0 && <a href="#reviews" className="mt-3 inline-block"><Stars rating={product.ratingAvg} count={product.ratingCount} /></a>}
          {product.description && <p className="mt-6 whitespace-pre-line leading-relaxed text-muted">{product.description}</p>}
          <p className={`mt-6 text-sm font-medium ${product.stock === 0 ? "text-danger" : product.stock <= 5 ? "text-warn" : "text-accent"}`}>
            {product.stock === 0 ? "Sold out" : product.stock <= 5 ? `Only ${product.stock} left` : "In stock"}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {product.stock > 0 && <Quantity label={product.name} value={Math.min(qty, Math.max(1, left))} max={left} onChange={setQty} />}
            <Button className="min-w-44 flex-1" disabled={left === 0} loading={busy} onClick={() => void add(product, Math.min(qty, left)).then(() => setQty(1))}>
              {product.stock === 0 ? "Sold out" : left === 0 ? "All in your cart" : "Add to cart"}
            </Button>
            <Button variant="outline" aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Save to wishlist"} loading={toggle.isPending}
              onClick={() => (user ? toggle.mutate() : navigate("/login", { state: { from: location.pathname } }))}>
              {!toggle.isPending && <Heart className={`size-4 ${saved ? "fill-ink" : ""}`} />}
            </Button>
          </div>
          {inCart > 0 && <p className="mt-3 text-sm"><span aria-live="polite">{inCart} in your cart.</span> <Link to="/cart" className="underline">View cart</Link></p>}
          <p className="mt-6 border-t border-line pt-6 text-sm text-muted">Free shipping on orders of $75 or more, otherwise $5.99.</p>
        </div>
      </div>

      <section id="reviews" className="mt-20 scroll-mt-24 border-t border-line pt-10">
        <h2 className="mb-6 text-2xl">Reviews</h2>
        <div className="grid gap-10 md:grid-cols-[1fr_22rem]">
          {reviews.length ? (
            <ul className="space-y-7">
              {reviews.map((r) => (
                <li key={r._id}>
                  <Stars rating={r.rating} />
                  {r.comment && <p className="mt-2">{r.comment}</p>}
                  <p className="mt-1.5 text-sm text-muted">{r.username}, {date(r.createdAt)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted">No reviews yet.</p>}
          {user ? <ReviewForm id={id} /> : <p className="text-sm text-muted">Bought this? <Link to="/login" state={{ from: location.pathname }} className="font-medium text-ink underline">Sign in</Link> to review it.</p>}
        </div>
      </section>
    </>
  );
};

export default ProductDetail;
