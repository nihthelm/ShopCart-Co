import { Link, useNavigate } from "react-router-dom";
import OrderSummary from "../../components/common/OrderSummary";
import { Button, ButtonLink, Empty, FormError, PageTitle, Photo, Quantity, Skeleton } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useCart, useQuote } from "../../hooks/useCart";
import { errorMessage } from "../../lib/api";
import { money, plural } from "../../lib/format";

const CartPage = () => {
  const { items, count, loading, busy, setQty } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const quote = useQuote(items);

  if (loading) return <><PageTitle title="Your cart" /><Skeleton className="h-64" /></>;
  if (!items.length) return <><PageTitle title="Your cart" /><Empty title="Your cart is empty" action={<ButtonLink to="/shop">Browse the shop</ButtonLink>}>Things you add will wait for you here.</Empty></>;
  return (
    <>
      <PageTitle title="Your cart"><p className="text-sm text-muted">{plural(count, "item")}</p></PageTitle>
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14">
        <ul className="divide-y divide-line border-y border-line">
          {items.map(({ product, qty }) => (
            <li key={product._id} className="flex gap-4 py-5 sm:gap-6">
              <Link to={`/products/${product._id}`} tabIndex={-1} aria-hidden className="shrink-0"><Photo src={product.images[0]} alt="" width={240} className="h-28 w-22 rounded-md" /></Link>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                <div className="flex justify-between gap-4">
                  <div>
                    <Link to={`/products/${product._id}`} className="font-medium hover:underline">{product.name}</Link>
                    <p className="mt-1 text-sm text-muted">{money(product.price)} each</p>
                    {qty > product.stock && <p className="mt-1 text-sm text-danger">{product.stock ? `Only ${product.stock} left` : "Sold out. Remove it to continue."}</p>}
                  </div>
                  <p className="font-medium tabular-nums">{money(product.price * qty)}</p>
                </div>
                <div className="flex items-center justify-between">
                  <Quantity label={product.name} value={qty} max={product.stock} disabled={busy} onChange={(next) => setQty(product, next)} />
                  <button onClick={() => setQty(product, 0)} disabled={busy} className="p-2 text-sm text-muted underline hover:text-ink">Remove<span className="sr-only"> {product.name}</span></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="self-start rounded-lg bg-paper p-6">
          <h2 className="mb-5 text-lg">Summary</h2>
          {quote.isError ? <FormError>{errorMessage(quote.error)}</FormError> : quote.data ? <OrderSummary breakdown={quote.data.breakdown} /> : <Skeleton className="h-32" />}
          <Button size="lg" className="mt-6 w-full" disabled={quote.isError || !quote.data} onClick={() => navigate("/checkout")}>{user ? "Check out" : "Sign in to check out"}</Button>
          {!user && <p className="mt-3 text-center text-sm text-muted">Your cart comes with you.</p>}
        </aside>
      </div>
    </>
  );
};

export default CartPage;
