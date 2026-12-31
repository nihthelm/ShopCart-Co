import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Stripe, StripeCardElement } from "@stripe/stripe-js";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import OrderSummary from "../../components/common/OrderSummary";
import { Button, ButtonLink, Empty, FormError, PageTitle, Photo, Skeleton } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useCart, useQuote } from "../../hooks/useCart";
import { api, errorMessage } from "../../lib/api";
import { charge, money } from "../../lib/format";
import type { Address } from "../../lib/types";
import AddressForm from "../user/AddressForm";
import { getStripe, loadRazorpay, payWithRazorpay, type RazorpayOrder } from "./payment";

type Method = "card" | "razorpay";

const Step = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="border-t border-line py-8 first:border-t-0 first:pt-0">
    <div className="mb-4 flex items-baseline justify-between"><h2 className="text-xl">{title}</h2>{action}</div>
    {children}
  </section>
);
const Option = ({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) => (
  <label className={`flex items-start gap-3 rounded-md border p-4 text-sm has-focus-visible:outline-2 has-focus-visible:outline-accent ${checked ? "border-accent bg-accent-soft/50" : "border-line hover:border-ink/40"}`}>
    <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 size-4 accent-accent" />
    <span className="flex-1">{children}</span>
  </label>
);

const CardForm = ({ onReady }: { onReady: (card: { stripe: Stripe; element: StripeCardElement } | null) => void }) => {
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let element: StripeCardElement | undefined;
    let left = false;
    getStripe()
      .then((stripe) => {
        if (left || !stripe || !box.current) return;
        element = stripe.elements().create("card", { style: { base: { fontSize: "16px", color: "#1b1c1a", "::placeholder": { color: "#5f625c" } } } });
        element.on("ready", () => setLoading(false));
        element.on("change", (event) => { setError(event.error?.message ?? ""); onReady(event.complete ? { stripe, element: element! } : null); });
        element.mount(box.current);
      })
      .catch(() => { setLoading(false); setError("The card form didn't load. Check your connection and reload the page."); });
    return () => { left = true; element?.destroy(); onReady(null); };
  }, [onReady]);
  return (
    <div className="pb-2">
      <div ref={box} data-testid="card" className="min-h-12 rounded-md border border-ink/25 px-3 py-3.5" />
      {loading && <p className="mt-2 text-sm text-muted">Loading the secure card form…</p>}
      {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : <p className="mt-2 text-sm text-muted">Test mode: use card 4242 4242 4242 4242, any future date and any CVC.</p>}
    </div>
  );
};

const Checkout = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { seesAdmin, isAdmin } = useAuth();
  const { items, loading } = useCart();
  const [coupon, setCoupon] = useState<string>();
  const quote = useQuote(items, coupon);
  const withoutCoupon = useQuote(items);
  const addresses = useQuery({ queryKey: ["addresses"], queryFn: async () => (await api.get<Address[]>("/users/me/addresses")).data });

  const [chosen, setChosen] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [method, setMethod] = useState<Method>();
  const [card, setCard] = useState<{ stripe: Stripe; element: StripeCardElement } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const saved = addresses.data ?? [];
  const addressId = chosen ?? (saved.find((a) => a.isDefault) ?? saved[0])?._id;
  const couponFailed = Boolean(coupon) && quote.isError;
  const totals = couponFailed ? withoutCoupon.data : quote.data;

  if (loading || addresses.isPending) return <><PageTitle title="Checkout" /><Skeleton className="h-96" /></>;
  if (!items.length && !paying) return <Empty title="Your cart is empty" action={<ButtonLink to="/shop">Browse the shop</ButtonLink>} />;

  const applyCoupon = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCoupon(String(new FormData(event.currentTarget).get("coupon")).trim().toUpperCase() || undefined);
  };

  const finish = async (orderId: string) => {
    await Promise.all(["cart", "orders", "products", "product"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    navigate(`/orders/${orderId}?placed=1`, { replace: true });
  };
  const pay = async () => {
    setError("");
    setPaying(true);
    const body = { shippingAddressId: addressId, couponCode: couponFailed ? undefined : coupon };
    try {
      if (method === "card" && card) {
        const { data } = await api.post<{ clientSecret: string; orderId: string }>("/payments/stripe/create-intent", body);
        const result = await card.stripe.confirmCardPayment(data.clientSecret, { payment_method: { card: card.element } });
        if (result.error) setError(result.error.message ?? "The payment didn't go through.");
        else return await finish(data.orderId);
      } else if (method === "razorpay") {
        const { data } = await api.post<RazorpayOrder>("/payments/razorpay/create-order", body);
        const payment = await payWithRazorpay(data);
        if (!payment) setError("You closed the payment window. Nothing was charged.");
        else {
          await api.post("/payments/razorpay/verify", { ...payment, orderId: data.orderId });
          return await finish(data.orderId);
        }
      }
    } catch (e) {
      setError(errorMessage(e));
    }
    setPaying(false);
  };

  const problem = seesAdmin && !isAdmin ? "The demo account can look but not buy."
    : !addressId ? "Add a delivery address to continue."
    : !method ? "Choose how to pay."
    : method === "card" && !card ? "Enter your card details."
    : !totals ? "" : null;

  return (
    <>
      <PageTitle title="Checkout" />
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-14">
        <div>
          <Step title="Delivery address" action={saved.length > 0 && !adding && <button onClick={() => setAdding(true)} className="text-sm font-medium underline">Add another</button>}>
            {adding || !saved.length
              ? <AddressForm onSaved={(all) => { setChosen(all.at(-1)?._id); setAdding(false); }} onCancel={saved.length ? () => setAdding(false) : undefined} />
              : (
                <div className="space-y-3" role="radiogroup" aria-label="Delivery address">
                  {saved.map((a) => (
                    <Option key={a._id} name="address" checked={a._id === addressId} onChange={() => setChosen(a._id)}>
                      <span className="font-medium">{a.label}</span><br /><span className="text-muted">{a.street}, {a.city}, {a.state} {a.zip}, {a.country}</span>
                    </Option>
                  ))}
                </div>
              )}
          </Step>

          <Step title="Payment">
            <div className="space-y-3" role="radiogroup" aria-label="Payment method">
              <Option name="method" checked={method === "card"} onChange={() => setMethod("card")}>
                <span className="font-medium">Card</span><br /><span className="text-muted">Visa, Mastercard or Amex, through Stripe</span>
              </Option>
              {method === "card" && <CardForm onReady={setCard} />}
              <Option name="method" checked={method === "razorpay"} onChange={() => { setMethod("razorpay"); void loadRazorpay().catch(() => setError("Razorpay didn't load. Check your connection and try again.")); }}>
                <span className="font-medium">UPI, net banking or wallet</span><br />
                <span className="text-muted">Through Razorpay{quote.data && quote.data.razorpay.currency !== "USD" && <>. You'll be charged {charge(totals?.razorpay.amount ?? 0, quote.data.razorpay.currency)} at {quote.data.razorpay.rate} per US dollar</>}</span>
              </Option>
            </div>
          </Step>
        </div>

        <aside className="self-start rounded-lg bg-paper p-6 lg:sticky lg:top-24">
          <h2 className="mb-5 text-lg">Your order</h2>
          <ul className="mb-5 space-y-4">
            {items.map(({ product, qty }) => (
              <li key={product._id} className="flex items-center gap-3 text-sm">
                <Photo src={product.images[0]} alt="" width={120} className="h-14 w-11 shrink-0 rounded" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{product.name}</span><span className="text-muted">Quantity {qty}</span></span>
                <span className="tabular-nums">{money(product.price * qty)}</span>
              </li>
            ))}
          </ul>
          <form onSubmit={applyCoupon} className="mb-5 flex gap-2">
            <input name="coupon" aria-label="Coupon code" placeholder="Coupon code" className="h-10 min-w-0 flex-1 rounded-md border border-ink/25 bg-white px-3 text-sm uppercase placeholder:normal-case" />
            <Button type="submit" variant="outline" size="sm" className="h-10" loading={Boolean(coupon) && quote.isFetching}>Apply</Button>
          </form>
          {couponFailed && <p role="alert" className="-mt-3 mb-5 text-sm text-danger">{errorMessage(quote.error)}</p>}
          {totals ? <OrderSummary breakdown={totals.breakdown} couponCode={totals.couponCode} /> : quote.isError ? <FormError>{errorMessage(quote.error)}</FormError> : <Skeleton className="h-32" />}
          <Button size="lg" className="mt-6 w-full" disabled={problem !== null} loading={paying} onClick={() => void pay()}>
            {!totals ? "Pay" : `Pay ${method === "razorpay" ? charge(totals.razorpay.amount, totals.razorpay.currency) : money(totals.breakdown.totalAmount)}`}
          </Button>
          {problem && <p className="mt-3 text-center text-sm text-muted">{problem}</p>}
          <div className="mt-4"><FormError>{error}</FormError></div>
        </aside>
      </div>
    </>
  );
};

export default Checkout;
