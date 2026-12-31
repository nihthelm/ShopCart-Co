import { loadStripe } from "@stripe/stripe-js/pure";
import type { Order } from "../../lib/types";

/* Neither payment script is downloaded until its method is chosen. */

export const getStripe = () => loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? "");

export interface RazorpayOrder { rzpOrderId: string; amount: number; currency: string; keyId: string; orderId: Order["_id"] }
export interface RazorpayPayment { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayOptions {
  key: string; amount: number; currency: string; order_id: string; name: string; description: string;
  theme: { color: string }; handler: (payment: RazorpayPayment) => void; modal: { ondismiss: () => void };
}
declare global { interface Window { Razorpay?: new (options: RazorpayOptions) => { open: () => void } } }

let script: Promise<void> | undefined;
export const loadRazorpay = () =>
  (script ??= new Promise<void>((resolve, reject) => {
    const tag = Object.assign(document.createElement("script"), { src: "https://checkout.razorpay.com/v1/checkout.js", onload: () => resolve() });
    tag.onerror = () => { script = undefined; tag.remove(); reject(new Error("Razorpay didn't load")); };
    document.head.append(tag);
  }));

/** Opens Razorpay's window. Resolves with the payment, or null if the shopper closes it. */
export const payWithRazorpay = async (order: RazorpayOrder) => {
  await loadRazorpay();
  return new Promise<RazorpayPayment | null>((resolve) => {
    new window.Razorpay!({
      key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.rzpOrderId,
      name: "ShopCart Co.", description: "Your order", theme: { color: "#1d5c45" },
      handler: resolve, modal: { ondismiss: () => resolve(null) },
    }).open();
  });
};
